import { Platform } from 'react-native';
import type { RawRecord, CustomAccountMappings } from '../../types';
import * as FileSystem from 'expo-file-system/legacy';
import { findUnmappedAccounts } from '../core/attribution';
import { isKnownCurrency } from '../core/parsing';
import { sanitizeRawRecord } from '../core/rawRecord';
import { auditRecordsForImport, type RecordAuditFinding } from './recordAuditService';
import { extractMerchantName, normalizeNoteLines } from '../merchant/merchantParse';

function resolveNativeFileUri(fileObjOrUri: unknown): string {
  if (typeof fileObjOrUri === 'string') return fileObjOrUri.trim();
  if (!fileObjOrUri || typeof fileObjOrUri !== 'object') return '';
  const maybeUri = (fileObjOrUri as { uri?: unknown }).uri;
  if (typeof maybeUri === 'string') return maybeUri.trim();
  if (maybeUri != null) return String(maybeUri).trim();
  return '';
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function readNativeFileBytes(fileUri: string): Promise<Uint8Array> {
  const errors: string[] = [];

  try {
    const base64 = await FileSystem.readAsStringAsync(fileUri, { encoding: 'base64' });
    if (base64) return base64ToBytes(base64);
    errors.push('legacy base64 empty');
  } catch (error) {
    errors.push(`legacy: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const response = await fetch(fileUri);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const ab = await response.arrayBuffer();
    if (ab.byteLength > 0) return new Uint8Array(ab);
    errors.push('fetch empty');
  } catch (error) {
    errors.push(`fetch: ${error instanceof Error ? error.message : String(error)}`);
  }

  throw new Error(errors.join(' | ') || '無法讀取檔案內容');
}

function decodeCsvBuffer(buf: Uint8Array, encoding: string): string {
  if (encoding === 'big5') {
    return new TextDecoder('big5').decode(buf);
  }
  // 去掉 UTF-8 BOM，避免第一欄表頭異常
  const hasBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
  const payload = hasBom ? buf.subarray(3) : buf;
  return new TextDecoder('utf-8').decode(payload);
}

// 輔助函數：讀取檔案內容並解碼 (支援 Web 與 Native)
export const readFileContent = async (fileObjOrUri: unknown, encoding: string): Promise<string> => {
  try {
    // 只在真正的 Web File 走 FileReader；RN 0.8x 也有全域 File，不可誤判
    const isWebFile =
      Platform.OS === 'web' &&
      typeof File !== 'undefined' &&
      fileObjOrUri instanceof File;

    if (isWebFile) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const result = e.target?.result;
          if (encoding === 'big5' && result instanceof ArrayBuffer) {
            resolve(decodeCsvBuffer(new Uint8Array(result), 'big5'));
          } else if (result instanceof ArrayBuffer) {
            resolve(decodeCsvBuffer(new Uint8Array(result), 'utf-8'));
          } else {
            resolve(String(result ?? '').replace(/^\uFEFF/, ''));
          }
        };
        reader.onerror = () => reject(new Error('讀取檔案失敗'));

        if (encoding === 'big5') {
          reader.readAsArrayBuffer(fileObjOrUri);
        } else {
          reader.readAsText(fileObjOrUri, 'UTF-8');
        }
      });
    }

    const fileUri = resolveNativeFileUri(fileObjOrUri);
    if (!fileUri) {
      throw new Error('找不到可讀取的檔案路徑（uri 為空）');
    }

    const buf = await readNativeFileBytes(fileUri);
    const text = decodeCsvBuffer(buf, encoding);
    if (!text.trim()) {
      throw new Error('檔案內容是空的，請確認選到的是 AndroMoney CSV');
    }
    return text;
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    throw new Error(`無法讀取檔案或編碼不支援 (${encoding})：${message}`);
  }
};

export type CsvParseErrorCode =
  | 'UNPAIRED_QUOTES'
  | 'TOO_FEW_LINES'
  | 'MISSING_HEADERS'
  | 'COLUMN_COUNT';

export class CsvParseError extends Error {
  readonly code: CsvParseErrorCode;

  constructor(code: CsvParseErrorCode, message: string) {
    super(message);
    this.name = 'CsvParseError';
    this.code = code;
  }
}

/** AndroMoney 完整匯出必要表頭（缺一不可；外幣欄仍允許任意幣別值） */
export const REQUIRED_ANDRO_MONEY_HEADERS = [
  'Id',
  '幣別',
  '金額',
  '分類',
  '日期',
  '付款(轉出)',
  '收款(轉入)',
  '備註',
  '專案',
  'uid',
] as const;

/** 僅在引號外換行才切列，保留備註等多行欄位。 */
export const splitCsvRecords = (csvText: string): string[] => {
  const records: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i += 1) {
    const char = csvText[i];
    if (char === '"') {
      if (inQuotes && csvText[i + 1] === '"') {
        current += '""';
        i += 1;
      } else {
        inQuotes = !inQuotes;
        current += char;
      }
      continue;
    }
    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && csvText[i + 1] === '\n') i += 1;
      if (current.trim() !== '') records.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (inQuotes) {
    throw new CsvParseError('UNPAIRED_QUOTES', 'CSV 引號未成對，可能檔案截斷或欄位錯位');
  }
  if (current.trim() !== '') records.push(current);
  return records;
};

const parseCsvLine = (line: string, rowLabel = '資料列'): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  if (inQuotes) {
    throw new CsvParseError('UNPAIRED_QUOTES', `${rowLabel} 引號未成對`);
  }
  result.push(current.trim());
  return result;
};

function cleanHeaderName(header: string): string {
  return header.replace(/^"|"$/g, '').replace(/^\uFEFF/, '').trim();
}

export function assertAndroMoneyHeaders(headers: string[]): void {
  const set = new Set(headers.map(cleanHeaderName));
  const missing = REQUIRED_ANDRO_MONEY_HEADERS.filter((name) => !set.has(name));
  if (missing.length > 0) {
    throw new CsvParseError(
      'MISSING_HEADERS',
      `表頭缺少必要欄位：${missing.join('、')}`,
    );
  }
}

// 輔助函數：解析 CSV 數據，處理引號並移除多餘空白
export const parseCsvData = (csvText: string): RawRecord[] => {
  const lines = splitCsvRecords(csvText);

  if (lines.length < 3) {
    throw new CsvParseError(
      'TOO_FEW_LINES',
      'CSV 檔案的格式不符合預期（至少需要 meta、表頭、一筆資料）。',
    );
  }

  const rawHeaders = parseCsvLine(lines[1], '表頭');
  const headers = rawHeaders.map(cleanHeaderName);
  assertAndroMoneyHeaders(headers);
  const expectedColumns = headers.length;

  const rows = lines.slice(2).map((line, index) => {
    const rowNo = index + 1;
    const values = parseCsvLine(line, `第 ${rowNo} 筆`);
    if (values.length !== expectedColumns) {
      throw new CsvParseError(
        'COLUMN_COUNT',
        `第 ${rowNo} 筆欄位數為 ${values.length}，表頭為 ${expectedColumns}；拒絕同步以避免欄位錯位`,
      );
    }

    const rowObject: Record<string, string> = {};
    headers.forEach((header, colIndex) => {
      const rawValue = values[colIndex] ?? '';
      const unquoted = rawValue.replace(/^"|"$/g, '');
      rowObject[header] = header === '備註' ? unquoted : unquoted.trim();
    });

    // 兼容性映射：AndroMoney 常用 '主類別'，程式碼常用 '分類'
    if (rowObject['主類別'] && !rowObject['分類']) {
      rowObject['分類'] = rowObject['主類別'];
    }

    // 完整快照同步要求穩定 UID；缺 UID 不發明隨機 id（由 validateSnapshotRecords 擋下）
    const stableId = String(rowObject['uid'] || rowObject['Id'] || rowObject['id'] || '').trim();
    if (stableId) rowObject.id = stableId;
    return rowObject as unknown as RawRecord;
  });

  return rows;
};

export type ImportReport = {
  totalRows: number;
  /** CSV 仍保留；財務分析不納入（非刪除） */
  systemSkipped: number;
  importableRows: number;
  merchantFromField: number;
  merchantFromNotes: number;
  merchantFallback: number;
  merchantEmpty: number;
  unmappedAccounts: string[];
  /** 匯率表未支援、加總時會排除的幣別 */
  unknownCurrencies: string[];
  uniqueProjects: number;
  dateMin: string | null;
  dateMax: string | null;
  /** 唯讀建議檢查（不會自動套用） */
  reviewHints: RecordAuditFinding[];
  reviewHintCounts: { high: number; medium: number; low: number; info: number };
};

/** 匯入前分析：略過筆數、商家抽取來源、未對應帳戶等 */
export const analyzeImport = (
  rawRecords: RawRecord[],
  customMappings: CustomAccountMappings = {}
): ImportReport => {
  let systemSkipped = 0;
  let merchantFromField = 0;
  let merchantFromNotes = 0;
  let merchantFallback = 0;
  let merchantEmpty = 0;
  const projects = new Set<string>();
  const unknownCurrencySet = new Set<string>();
  let dateMin: string | null = null;
  let dateMax: string | null = null;

  rawRecords.forEach((r) => {
    if (r['分類'] === 'SYSTEM' || r['主類別'] === 'SYSTEM') {
      systemSkipped += 1;
      return;
    }
    const date = (r['日期'] || '').toString();
    if (date.length >= 8) {
      if (!dateMin || date < dateMin) dateMin = date;
      if (!dateMax || date > dateMax) dateMax = date;
    }
    if (r['專案']) projects.add(r['專案']);
    const currency = String(r['幣別'] ?? '').trim();
    if (currency && !isKnownCurrency(currency)) {
      unknownCurrencySet.add(currency);
    }

    const field = (r['商家(公司)'] || '').trim();
    if (field) {
      merchantFromField += 1;
      return;
    }
    const notes = r['備註'] || '';
    const lines = normalizeNoteLines(notes);
    const hasMerchantLine = lines.some((l) => l.startsWith('商家:') || l.startsWith('商家：'));
    if (hasMerchantLine || /商家[:：]/.test(notes)) {
      merchantFromNotes += 1;
      return;
    }
    const extracted = extractMerchantName(r);
    if (!extracted) merchantEmpty += 1;
    else merchantFallback += 1;
  });

  const reviewHints = auditRecordsForImport(rawRecords);
  const reviewHintCounts = { high: 0, medium: 0, low: 0, info: 0 };
  for (const h of reviewHints) {
    reviewHintCounts[h.severity] += 1;
  }

  return {
    totalRows: rawRecords.length,
    systemSkipped,
    importableRows: rawRecords.length - systemSkipped,
    merchantFromField,
    merchantFromNotes,
    merchantFallback,
    merchantEmpty,
    unmappedAccounts: findUnmappedAccounts(rawRecords, customMappings),
    unknownCurrencies: Array.from(unknownCurrencySet).sort(),
    uniqueProjects: projects.size,
    dateMin,
    dateMax,
    reviewHints,
    reviewHintCounts,
  };
};

/** AndroMoney 來源欄（比對內容差異時忽略本機 isReconciled） */
const ANDRO_MONEY_COMPARE_FIELDS = [
  'Id',
  'uid',
  '幣別',
  '金額',
  '分類',
  '主類別',
  '子分類',
  '日期',
  '付款(轉出)',
  '收款(轉入)',
  '備註',
  'Periodic',
  '專案',
  '商家(公司)',
  '時間',
] as const;

export type UpsertResult = {
  records: RawRecord[];
  added: number;
  updated: number;
  /** 內容未變（含保留對帳） */
  unchanged: number;
  /** @deprecated 同 unchanged；舊測試相容 */
  kept: number;
  removed: number;
};

export type SnapshotSyncErrorCode = 'MISSING_UID' | 'DUPLICATE_UID' | 'EMPTY';

export class SnapshotSyncError extends Error {
  readonly code: SnapshotSyncErrorCode;

  constructor(code: SnapshotSyncErrorCode, message: string) {
    super(message);
    this.name = 'SnapshotSyncError';
    this.code = code;
  }
}

function fieldText(value: unknown): string {
  if (value == null) return '';
  return String(value);
}

/** 僅比較 AndroMoney 帳務欄；本機對帳狀態不參與 */
export function androMoneyFieldsEqual(a: RawRecord, b: RawRecord): boolean {
  for (const key of ANDRO_MONEY_COMPARE_FIELDS) {
    if (fieldText(a[key]) !== fieldText(b[key])) return false;
  }
  return true;
}

/** 快照同步前驗證：不可缺 UID、不可重複、不可空 */
export function validateSnapshotRecords(incoming: RawRecord[]): void {
  if (incoming.length === 0) {
    throw new SnapshotSyncError('EMPTY', 'CSV 沒有可同步的紀錄');
  }
  const seen = new Set<string>();
  for (let i = 0; i < incoming.length; i += 1) {
    const id = String(incoming[i].id || '').trim();
    if (!id) {
      throw new SnapshotSyncError(
        'MISSING_UID',
        `第 ${i + 1} 筆缺少穩定 UID（uid／Id），無法執行完整快照同步`,
      );
    }
    if (seen.has(id)) {
      throw new SnapshotSyncError(
        'DUPLICATE_UID',
        `CSV 出現重複 UID「${id}」，請修正後再同步`,
      );
    }
    seen.add(id);
  }
}

export type SnapshotDiffPreview = {
  added: number;
  updated: number;
  unchanged: number;
  removed: number;
  removedIds: string[];
  /** 刪除佔本機比例；用於大量刪除警告 */
  removedRatio: number;
};

/** 是否需要 bump ledger／寫入 SQLite（相同快照應為 false） */
export function hasSnapshotLedgerChanges(
  result: Pick<UpsertResult, 'added' | 'updated' | 'removed'> | SnapshotDiffPreview,
): boolean {
  return result.added > 0 || result.updated > 0 || result.removed > 0;
}

/**
 * 只計算差分，不視為「已套用」。驗證失敗會丟錯且不應寫入。
 * 歷史外幣不會阻止預覽／同步（匯率未知僅影響加總）。
 */
export function previewSnapshotDiff(
  existing: RawRecord[],
  incoming: RawRecord[],
): SnapshotDiffPreview {
  validateSnapshotRecords(incoming);

  const existingIds: string[] = [];
  const existingById = new Map<string, RawRecord>();
  existing.forEach((r) => {
    const id = String(r.id || '').trim();
    if (!id) return;
    existingIds.push(id);
    existingById.set(id, r);
  });

  const incomingIds = new Set<string>();
  let added = 0;
  let updated = 0;
  let unchanged = 0;

  incoming.forEach((r) => {
    const id = String(r.id || '').trim();
    incomingIds.add(id);
    const prev = existingById.get(id);
    if (!prev) {
      added += 1;
      return;
    }
    if (androMoneyFieldsEqual(prev, r)) unchanged += 1;
    else updated += 1;
  });

  const removedIds = existingIds.filter((id) => !incomingIds.has(id));
  const removed = removedIds.length;
  const base = existingIds.length;
  return {
    added,
    updated,
    unchanged,
    removed,
    removedIds,
    removedRatio: base > 0 ? removed / base : 0,
  };
}

/**
 * 完整歷史 CSV 快照同步（AndroMoney 為真相來源）。
 * - 新 UID → 新增
 * - 同 UID、帳務欄不同 → 更新（永遠保留本機 isReconciled）
 * - 同 UID、內容相同 → unchanged
 * - 本機有、CSV 無 → 刪除
 */
export function syncSnapshotByUid(
  existing: RawRecord[],
  incoming: RawRecord[],
): UpsertResult {
  validateSnapshotRecords(incoming);

  const map = new Map<string, RawRecord>();
  existing.forEach((r) => {
    const id = String(r.id || '').trim();
    if (id) map.set(id, r);
  });

  const incomingIds = new Set<string>();
  let added = 0;
  let updated = 0;
  let unchanged = 0;

  incoming.forEach((r) => {
    const id = String(r.id || '').trim();
    incomingIds.add(id);
    if (map.has(id)) {
      const prev = map.get(id)!;
      if (androMoneyFieldsEqual(prev, r)) {
        unchanged += 1;
        return;
      }
      const merged: RawRecord = sanitizeRawRecord({ ...r, id });
      // isReconciled 永遠以本機為準（Finance App 專屬欄）
      if (prev.isReconciled !== undefined) {
        merged.isReconciled = prev.isReconciled;
      } else {
        delete merged.isReconciled;
      }
      map.set(id, merged);
      updated += 1;
    } else {
      const created = sanitizeRawRecord({ ...r, id });
      delete created.isReconciled;
      map.set(id, created);
      added += 1;
    }
  });

  let removed = 0;
  for (const id of Array.from(map.keys())) {
    if (!incomingIds.has(id)) {
      map.delete(id);
      removed += 1;
    }
  }

  return {
    records: Array.from(map.values()),
    added,
    updated,
    unchanged,
    kept: unchanged,
    removed,
  };
}

/** @deprecated 改用 syncSnapshotByUid（永遠完整快照） */
export const upsertRecordsById = (
  existing: RawRecord[],
  incoming: RawRecord[],
  _options: { syncDelete?: boolean } = {},
): UpsertResult => syncSnapshotByUid(existing, incoming);
