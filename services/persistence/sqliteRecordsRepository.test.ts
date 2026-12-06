import { createSQLiteRecordsRepository } from './sqliteRecordsRepository';
import type { RawRecord } from '../../types';

function createFakeDatabase(initialVersion = 0) {
  const tables = new Map<string, RawRecord>();
  const metadata = new Map<string, string>();
  const statements: string[] = [];
  let userVersion = initialVersion;
  const database = {
    async execAsync(sql: string) {
      statements.push(sql);
      const match = sql.match(/PRAGMA user_version\s*=\s*(\d+)/i);
      if (match) userVersion = Number(match[1]);
    },
    async runAsync(sql: string, ...params: unknown[]) {
      statements.push(sql);
      if (sql.startsWith('DELETE FROM records')) tables.clear();
      if (sql.startsWith('DELETE FROM metadata')) metadata.delete(String(params[0]));
      if (sql.includes('INSERT OR REPLACE INTO metadata')) metadata.set(String(params[0]), String(params[1]));
      if (sql.includes('INSERT OR REPLACE INTO records')) {
        const id = String(params[0]);
        tables.set(id, JSON.parse(String(params[7])) as RawRecord);
      }
      if (sql.startsWith('UPDATE records SET raw_json')) {
        const payload = JSON.parse(String(params[0])) as RawRecord;
        const id = String(params[1]);
        tables.set(id, payload);
      }
      return { changes: 1, lastInsertRowId: 1 };
    },
    async getAllAsync<T>(sql: string, ...params: unknown[]): Promise<T[]> {
      if (sql.includes('PRAGMA user_version')) {
        return [{ user_version: userVersion }] as T[];
      }
      if (sql.includes('FROM metadata')) {
        const value = metadata.get(String(params[0]));
        return value ? [{ value }] as T[] : [];
      }
      if (sql.includes('FROM records WHERE id = ?')) {
        const id = String(params[0]);
        const raw = tables.get(id);
        return raw ? [{ id, raw_json: JSON.stringify(raw) }] as T[] : [];
      }
      return Array.from(tables.entries()).map(([id, raw]) => ({ id, raw_json: JSON.stringify(raw) })) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>) { await task(); },
  };
  return { database, statements, tables, getVersion: () => userVersion };
}

const rows: RawRecord[] = [
  {
    id: 'r1', 日期: '20260101', 金額: '100', 幣別: 'TWD', 分類: '餐飲食品',
    '付款(轉出)': '現金', 專案: '正常開銷',
  },
];

describe('SQLite records repository seam', () => {
  it('writes and loads records in one transaction with indexed columns', async () => {
    const fake = createFakeDatabase();
    const repository = createSQLiteRecordsRepository({ database: fake.database });

    await repository.save(rows);
    expect(await repository.load()).toEqual(rows);
    expect(fake.statements.some(statement => statement.includes('CREATE INDEX IF NOT EXISTS idx_records_month_key'))).toBe(true);
    expect(fake.getVersion()).toBe(2);
  });

  it('migrates legacy JSON records once', async () => {
    const fake = createFakeDatabase();
    const legacy = {
      fileUri: 'legacy://records',
      load: jest.fn(async () => rows),
      save: jest.fn(async () => undefined),
      clear: jest.fn(async () => undefined),
    };
    const repository = createSQLiteRecordsRepository({ database: fake.database, legacyRepository: legacy });

    expect(await repository.load()).toEqual(rows);
    expect(await repository.load()).toEqual(rows);
    expect(legacy.load).toHaveBeenCalledTimes(1);
    expect(legacy.clear).toHaveBeenCalled();
  });

  it('does not re-migrate legacy JSON after clear', async () => {
    const fake = createFakeDatabase();
    let legacyRows: RawRecord[] = [...rows];
    const legacy = {
      fileUri: 'legacy://records',
      load: jest.fn(async () => legacyRows),
      save: jest.fn(async () => undefined),
      clear: jest.fn(async () => {
        legacyRows = [];
      }),
    };
    const repository = createSQLiteRecordsRepository({ database: fake.database, legacyRepository: legacy });

    expect(await repository.load()).toEqual(rows);
    await repository.clear();
    // 若誤刪遷移標記且 JSON 未清，舊列會幽靈復現；此處應維持空。
    legacyRows = [...rows];
    expect(await repository.load()).toEqual([]);
    expect(legacy.load).toHaveBeenCalledTimes(1);
  });

  it('patchReconciled updates raw_json without deleting the table', async () => {
    const fake = createFakeDatabase();
    const repository = createSQLiteRecordsRepository({ database: fake.database });
    await repository.save(rows);
    fake.statements.length = 0;

    await repository.patchReconciled!([{ id: 'r1', isReconciled: true }]);
    expect(fake.statements.some((sql) => sql.startsWith('DELETE FROM records'))).toBe(false);
    expect(fake.statements.some((sql) => sql.startsWith('UPDATE records SET raw_json'))).toBe(true);
    expect(fake.tables.get('r1')?.isReconciled).toBe(true);

    const loaded = await repository.load();
    expect(loaded[0].isReconciled).toBe(true);
  });

  it('save with sync-replace keeps SQLite as source and clears legacy', async () => {
    const fake = createFakeDatabase();
    const smaller: RawRecord[] = [{
      id: 'only', 日期: '20260301', 金額: '10', 幣別: 'TWD', 分類: '餐飲食品',
      '付款(轉出)': '現金', 專案: '正常開銷',
    }];
    const legacy = {
      fileUri: 'legacy://records',
      load: jest.fn(async () => rows),
      save: jest.fn(async () => undefined),
      clear: jest.fn(async () => undefined),
    };
    const repository = createSQLiteRecordsRepository({ database: fake.database, legacyRepository: legacy });

    await repository.load();
    await repository.save(smaller);
    expect(await repository.load()).toEqual(smaller);
    expect(legacy.clear).toHaveBeenCalled();
  });

  it('sanitizes ephemeral fields on save and v2 migration', async () => {
    const fake = createFakeDatabase(1);
    fake.tables.set('dirty', {
      id: 'dirty',
      日期: '20260102',
      金額: '50',
      幣別: 'TWD',
      分類: '餐飲食品',
      '付款(轉出)': '現金',
      postponedToPeriod: '2025-12',
      parsedDate: new Date(2026, 0, 2),
    } as RawRecord);

    const repository = createSQLiteRecordsRepository({ database: fake.database });
    const loaded = await repository.load();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].postponedToPeriod).toBeUndefined();
    expect(loaded[0].parsedDate).toBeUndefined();
    expect(fake.getVersion()).toBe(2);

    await repository.save([{
      ...rows[0],
      parsedDate: new Date(2026, 0, 1),
      postponedToPeriod: 'old',
    } as RawRecord]);
    const stored = fake.tables.get('r1');
    expect(stored?.parsedDate).toBeUndefined();
    expect(stored?.postponedToPeriod).toBeUndefined();
  });
});
