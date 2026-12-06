import type { RawRecord } from '../../types';
import { isValidDate, normalizeDate } from './parsing';

/**
 * 持久化／載入共用消毒：
 * - `parsedDate` 只是查詢衍生，永不入庫
 * - `postponedToPeriod` 為舊版本機欄位，讀寫皆剔除
 *
 * 新讀取路徑請優先 `RecordIndex`／`NormalizedRecord`，避免依賴 raw 上的衍生欄。
 */
export function sanitizeRawRecord(record: RawRecord): RawRecord {
  const next: RawRecord = { ...record };
  delete next.parsedDate;
  delete next.postponedToPeriod;
  return next;
}

export function sanitizeRawRecords(records: RawRecord[]): RawRecord[] {
  return records.map(sanitizeRawRecord);
}

/** 解析 raw 日期；有 in-memory `parsedDate` 時重用，否則走 normalizeDate。 */
export function getRawRecordDate(record: RawRecord): Date | null {
  if (record.parsedDate && isValidDate(record.parsedDate)) {
    return record.parsedDate;
  }
  const parsed = normalizeDate(record['日期']);
  return isValidDate(parsed) ? parsed : null;
}
