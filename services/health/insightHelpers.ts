import type { TransformedRecord } from '../../types';
import { isExpense, recordDate } from './financialHealthHelpers';

/** 將 pctChange 百分點（32）轉成洞察用小數（0.32）。 */
export function deltaFraction(curr: number, baseline: number): number | null {
  if (baseline === 0) return curr === 0 ? 0 : null;
  return (curr - baseline) / Math.abs(baseline);
}

export function idsInDateWindow(
  rows: TransformedRecord[],
  start: Date,
  end: Date,
  predicate: (row: TransformedRecord) => boolean = () => true,
): string[] {
  const startMs = start.getTime();
  const endMs = end.getTime();
  const ids: string[] = [];
  for (const row of rows) {
    if (!predicate(row)) continue;
    const d = recordDate(row);
    if (isNaN(d.getTime())) continue;
    const t = d.getTime();
    if (t < startMs || t > endMs) continue;
    const id = String(row.id || '').trim();
    if (id) ids.push(id);
  }
  return ids;
}

export function expenseIdsInWindow(
  rows: TransformedRecord[],
  start: Date,
  end: Date,
  extra?: (row: TransformedRecord) => boolean,
): string[] {
  return idsInDateWindow(rows, start, end, (row) => {
    if (!isExpense(row)) return false;
    return extra ? extra(row) : true;
  });
}

export function incomeIdsInWindow(
  rows: TransformedRecord[],
  start: Date,
  end: Date,
  extra?: (row: TransformedRecord) => boolean,
): string[] {
  return idsInDateWindow(rows, start, end, (row) => {
    if (row['記錄類型'] !== '收入') return false;
    return extra ? extra(row) : true;
  });
}
