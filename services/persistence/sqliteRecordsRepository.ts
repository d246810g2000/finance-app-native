import type { SQLiteDatabase } from 'expo-sqlite';
import type { RawRecord } from '../../types';
import { buildRecordIndex, normalizeRecord } from '../core/recordIndex';
import { sanitizeRawRecord, sanitizeRawRecords } from '../core/rawRecord';
import type { RecordsRepository, ReconciliationWrite } from './recordsRepository';

const DATABASE_NAME = 'finance_records.db';
/** v2：消毒 raw_json（剔除 parsedDate／postponedToPeriod）並重算索引欄。 */
export const RECORDS_SCHEMA_VERSION = 2;
/** 曾完成 JSON→SQLite 遷移（或已確立 SQLite 為唯一來源）。clear 後仍保留，避免幽靈重灌。 */
export const LEGACY_MIGRATED_KEY = 'legacy_records_migrated';

type SQLiteClient = Pick<SQLiteDatabase, 'execAsync' | 'runAsync' | 'getAllAsync' | 'withTransactionAsync'>;

export interface SQLiteRecordsRepositoryOptions {
  databaseName?: string;
  database?: SQLiteClient;
  legacyRepository?: RecordsRepository;
}

interface RecordRow {
  id: string;
  raw_json: string;
}

const CREATE_SQL = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS records (
    id TEXT PRIMARY KEY NOT NULL,
    date_ts INTEGER,
    month_key TEXT,
    account TEXT,
    project TEXT,
    category TEXT,
    amount_twd REAL NOT NULL,
    raw_json TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_records_date_ts ON records(date_ts);
  CREATE INDEX IF NOT EXISTS idx_records_month_key ON records(month_key);
  CREATE INDEX IF NOT EXISTS idx_records_account ON records(account);
  CREATE INDEX IF NOT EXISTS idx_records_project ON records(project);
  CREATE TABLE IF NOT EXISTS metadata (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
`;

function makeId(record: RawRecord, index: number): string {
  return String(record.id || `legacy_${index}`);
}

function parseRows(rows: RecordRow[]): RawRecord[] {
  return sanitizeRawRecords(rows.flatMap(row => {
    try {
      const parsed = JSON.parse(row.raw_json);
      return parsed && typeof parsed === 'object' ? [parsed as RawRecord] : [];
    } catch {
      return [];
    }
  }));
}

function persistedPayload(record: RawRecord, id: string): string {
  return JSON.stringify({ ...sanitizeRawRecord(record), id });
}

async function readUserVersion(database: SQLiteClient): Promise<number> {
  const rows = await database.getAllAsync<{ user_version: number }>('PRAGMA user_version');
  return Number(rows[0]?.user_version ?? 0);
}

async function writeUserVersion(database: SQLiteClient, version: number): Promise<void> {
  await database.execAsync(`PRAGMA user_version = ${version}`);
}

async function upsertNormalizedRecord(
  database: SQLiteClient,
  record: RawRecord,
  index: number,
): Promise<void> {
  const id = makeId(record, index);
  const sanitized = sanitizeRawRecord({ ...record, id });
  const normalized = normalizeRecord(sanitized);
  await database.runAsync(
    `INSERT OR REPLACE INTO records
      (id, date_ts, month_key, account, project, category, amount_twd, raw_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    normalized.dateTs,
    normalized.monthKey,
    normalized.account,
    normalized.project,
    normalized.category,
    normalized.amountTwd,
    persistedPayload(sanitized, id),
  );
}

/** 重寫全部 raw_json（消毒）並刷新索引欄。 */
async function migrateSanitizeRawJson(database: SQLiteClient): Promise<void> {
  const rows = await database.getAllAsync<RecordRow>('SELECT id, raw_json FROM records');
  if (rows.length === 0) return;
  await database.withTransactionAsync(async () => {
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      try {
        const parsed = JSON.parse(row.raw_json);
        if (!parsed || typeof parsed !== 'object') continue;
        await upsertNormalizedRecord(database, { ...(parsed as RawRecord), id: row.id }, index);
      } catch {
        // 壞列略過；下次 save 會整表重寫
      }
    }
  });
}

async function ensureSchema(database: SQLiteClient): Promise<void> {
  await database.execAsync(CREATE_SQL);
  const version = await readUserVersion(database);

  if (version < 2) {
    await migrateSanitizeRawJson(database);
  }

  if (version !== RECORDS_SCHEMA_VERSION) {
    await writeUserVersion(database, RECORDS_SCHEMA_VERSION);
  }
}

export function createSQLiteRecordsRepository(
  options: SQLiteRecordsRepositoryOptions = {},
): RecordsRepository {
  const legacyRepository = options.legacyRepository;
  let databasePromise: Promise<SQLiteClient> | null = options.database
    ? Promise.resolve(options.database)
    : null;
  let initialized: Promise<SQLiteClient> | null = null;

  const getDatabase = async (): Promise<SQLiteClient> => {
    if (!databasePromise) {
      const { openDatabaseAsync } = require('expo-sqlite') as typeof import('expo-sqlite');
      databasePromise = openDatabaseAsync(options.databaseName || DATABASE_NAME);
    }
    if (!initialized) {
      initialized = databasePromise.then(async database => {
        await ensureSchema(database);
        return database;
      });
    }
    return initialized;
  };

  const hasLegacyMigratedMarker = async (database: SQLiteClient): Promise<boolean> => {
    const marker = await database.getAllAsync<{ value: string }>(
      'SELECT value FROM metadata WHERE key = ?',
      LEGACY_MIGRATED_KEY,
    );
    return marker.length > 0;
  };

  const markLegacyMigrated = async (database: SQLiteClient): Promise<void> => {
    await database.runAsync(
      'INSERT OR REPLACE INTO metadata (key, value) VALUES (?, ?)',
      LEGACY_MIGRATED_KEY,
      new Date().toISOString(),
    );
  };

  /** SQLite 已是來源後清掉 JSON，避免 clear／完全取代後幽靈復現。 */
  const clearLegacyStore = async (): Promise<void> => {
    if (!legacyRepository) return;
    try {
      await legacyRepository.clear();
    } catch (error) {
      console.error('Failed to clear legacy records store', error);
    }
  };

  const migrateLegacyRecords = async (database: SQLiteClient): Promise<void> => {
    if (!legacyRepository) return;
    if (await hasLegacyMigratedMarker(database)) return;

    const legacyRecords = await legacyRepository.load();
    if (legacyRecords.length > 0) {
      await database.withTransactionAsync(async () => {
        for (let index = 0; index < legacyRecords.length; index += 1) {
          await upsertNormalizedRecord(database, legacyRecords[index], index);
        }
      });
    }
    await markLegacyMigrated(database);
    await clearLegacyStore();
  };

  return {
    fileUri: `sqlite://${options.databaseName || DATABASE_NAME}`,
    async load() {
      try {
        const database = await getDatabase();
        await migrateLegacyRecords(database);
        const rows = await database.getAllAsync<RecordRow>(
          'SELECT id, raw_json FROM records ORDER BY date_ts ASC, id ASC',
        );
        return parseRows(rows);
      } catch (error) {
        if (!legacyRepository) throw error;
        // 僅在「尚未遷移」時允許 JSON fallback；已遷移則不可讓舊 JSON 復活。
        try {
          const database = await getDatabase();
          if (await hasLegacyMigratedMarker(database)) throw error;
          return await legacyRepository.load();
        } catch (probeError) {
          if (probeError === error) throw error;
          throw error;
        }
      }
    },
    async save(records) {
      try {
        const database = await getDatabase();
        await database.withTransactionAsync(async () => {
          await database.runAsync('DELETE FROM records');
          const sanitized = sanitizeRawRecords(records);
          const index = buildRecordIndex(sanitized);
          for (let i = 0; i < index.normalized.length; i += 1) {
            const normalized = index.normalized[i];
            const id = normalized.id || `generated_${normalized.dateTs || Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            await database.runAsync(
              `INSERT OR REPLACE INTO records
                (id, date_ts, month_key, account, project, category, amount_twd, raw_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              id,
              normalized.dateTs,
              normalized.monthKey,
              normalized.account,
              normalized.project,
              normalized.category,
              normalized.amountTwd,
              persistedPayload(normalized.raw, id),
            );
          }
        });
        await markLegacyMigrated(database);
        await clearLegacyStore();
      } catch (error) {
        if (legacyRepository) return legacyRepository.save(records);
        throw error;
      }
    },
    async clear() {
      try {
        const database = await getDatabase();
        await database.withTransactionAsync(async () => {
          await database.runAsync('DELETE FROM records');
          // 保留／寫入遷移標記：清空後不得再從 legacy JSON 重灌。
          await markLegacyMigrated(database);
        });
        await clearLegacyStore();
      } catch (error) {
        if (legacyRepository) return legacyRepository.clear();
        throw error;
      }
    },
    async patchReconciled(updates: ReconciliationWrite[]) {
      if (!updates.length) return;
      const database = await getDatabase();
      await database.withTransactionAsync(async () => {
        for (const update of updates) {
          const id = String(update.id || '');
          if (!id) continue;
          const rows = await database.getAllAsync<RecordRow>(
            'SELECT id, raw_json FROM records WHERE id = ?',
            id,
          );
          if (!rows.length) continue;
          let parsed: RawRecord;
          try {
            parsed = JSON.parse(rows[0].raw_json) as RawRecord;
          } catch {
            continue;
          }
          const next: RawRecord = { ...parsed, id };
          if (update.isReconciled === true) next.isReconciled = true;
          else delete next.isReconciled;
          await database.runAsync(
            'UPDATE records SET raw_json = ? WHERE id = ?',
            persistedPayload(next, id),
            id,
          );
        }
      });
    },
  };
}
