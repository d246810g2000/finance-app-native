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
  if (current.trim() !== '') records.push(current);
  return records;
};

const parseCsvLine = (line: string): string[] => {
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
  result.push(current.trim());
  return result;
};

// 輔助函數：解析 CSV 數據，處理引號並移除多餘空白
export const parseCsvData = (csvText: string): RawRecord[] => {
  const lines = splitCsvRecords(csvText);

  if (lines.length < 3) {
    throw new Error('CSV 檔案的格式不符合預期 (至少需要 3 行數據，包含標題)。');
  }

  const headers = parseCsvLine(lines[1]);

  const rows = lines.slice(2).map(line => {
    const values = parseCsvLine(line);
    const rowObject: Record<string, string> = {};
    headers.forEach((header, index) => {
      // 移除引號與 BOM (Byte Order Mark)；備註等欄位保留內部換行。
      const cleanHeader = header.replace(/^"|"$/g, '').replace(/^\uFEFF/, '').trim();
      const rawValue = values[index] ?? '';
      const unquoted = rawValue.replace(/^"|"$/g, '');
      rowObject[cleanHeader] = cleanHeader === '備註' ? unquoted : unquoted.trim();
    });

    // 兼容性映射：AndroMoney 常用 '主類別'，程式碼常用 '分類'
    if (rowObject['主類別'] && !rowObject['分類']) {
      rowObject['分類'] = rowObject['主類別'];
    }

    // Prefer AndroMoney uid / Id as stable keys for incremental import
    const stableId = String(rowObject['uid'] || rowObject['Id'] || rowObject['id'] || '').trim();
    rowObject.id = stableId || (`gen_${Math.random().toString(36).slice(2, 11)}${Date.now().toString(36)}`);
    return rowObject as unknown as RawRecord;
  });

  return rows;
};

export type ImportReport = {
  totalRows: number;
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

export type UpsertResult = {
  records: RawRecord[];
  added: number;
  updated: number;
  kept: number;
  removed: number;
};

/** 依穩定 id（uid/Id）合併；CSV 有的更新／新增；syncDelete 時移除 CSV 沒有的本機列。
 * 更新同 id 時保留本機對帳欄位（isReconciled），除非 incoming 明確帶入。
 */
export const upsertRecordsById = (
  existing: RawRecord[],
  incoming: RawRecord[],
  options: { syncDelete?: boolean } = {}
): UpsertResult => {
  const { syncDelete = false } = options;
  const map = new Map<string, RawRecord>();
  existing.forEach((r) => {
    const id = String(r.id || '').trim();
    if (id) map.set(id, r);
  });

  const incomingIds = new Set<string>();
  let added = 0;
  let updated = 0;
  incoming.forEach((r) => {
    const id = String(r.id || '').trim();
    if (!id) {
      const gen = `gen_${Math.random().toString(36).slice(2, 11)}${Date.now().toString(36)}`;
      map.set(gen, sanitizeRawRecord({ ...r, id: gen }));
      incomingIds.add(gen);
      added += 1;
      return;
    }
    incomingIds.add(id);
    if (map.has(id)) {
      const prev = map.get(id)!;
      const merged: RawRecord = { ...r, id };
      // 本機對帳狀態優先：incoming 未帶時保留舊值
      if (r.isReconciled === undefined && prev.isReconciled !== undefined) {
        merged.isReconciled = prev.isReconciled;
      }
      map.set(id, sanitizeRawRecord(merged));
      updated += 1;
    } else {
      map.set(id, sanitizeRawRecord({ ...r, id }));
      added += 1;
    }
  });

  let removed = 0;
  if (syncDelete) {
    for (const id of Array.from(map.keys())) {
      if (!incomingIds.has(id)) {
        map.delete(id);
        removed += 1;
      }
    }
  }

  const records = Array.from(map.values());
  const kept = syncDelete ? 0 : Math.max(0, records.length - added - updated);
  return { records, added, updated, kept, removed };
};
