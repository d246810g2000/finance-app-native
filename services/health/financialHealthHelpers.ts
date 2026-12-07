/**
 * 財務健檢共用日期／列輔助函式。
 */
import type { RawRecord, TransformedRecord } from '../../types';
import { parseFormattedDate, shiftMonth } from '../../utils/dateUtils';

export function toMonthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** @deprecated 請改從 `utils/dateUtils` 匯入。 */
export { shiftMonth };

export function monthStart(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function monthEnd(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
}

export function recordDate(r: TransformedRecord | RawRecord): Date {
  const raw = (r as TransformedRecord)['日期'] || (r as RawRecord)['日期'] || '';
  return parseFormattedDate(String(raw));
}

export function inMonth(d: Date, target: Date): boolean {
  return d.getFullYear() === target.getFullYear() && d.getMonth() === target.getMonth();
}

export type DateWindow = { start: Date; end: Date };

/** 含端點的閉合日期窗；無效日期視為不在窗內。 */
export function inDateWindow(d: Date, window: DateWindow): boolean {
  if (isNaN(d.getTime())) return false;
  const t = d.getTime();
  return t >= window.start.getTime() && t <= window.end.getTime();
}

/** 若有 window 用窗；否則退回整月 inMonth。 */
export function inMonthOrWindow(d: Date, target: Date, window?: DateWindow): boolean {
  if (window) return inDateWindow(d, window);
  return !isNaN(d.getTime()) && inMonth(d, target);
}

export function filterRawRecordsByDateWindow(
  records: RawRecord[],
  window: DateWindow,
): RawRecord[] {
  return records.filter((record) => inDateWindow(recordDate(record), window));
}

export function pctChange(curr: number, prev: number): number | null {
  if (prev === 0) return curr === 0 ? 0 : null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

export function roundMoney(n: number): number {
  return Math.round(n);
}

export function expenseAbs(r: TransformedRecord): number {
  return Math.abs(r['金額'] || 0);
}

export function isExpense(r: TransformedRecord): boolean {
  return r['記錄類型'] === '支出';
}

export function isIncome(r: TransformedRecord): boolean {
  return r['記錄類型'] === '收入';
}
