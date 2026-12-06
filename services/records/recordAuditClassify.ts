/** 紀錄分類判斷（系統／轉帳／代付／收支）。 */
import type { RawRecord } from '../../types';

export function twdAmount(r: RawRecord): number {
  const raw = String(r['金額'] || '').replace(/[,￥$€£]/g, '').trim();
  return Math.abs(parseFloat(raw) || 0);
}

export function ymd(r: RawRecord): string {
  return String(r['日期'] || '').replace(/\D/g, '').slice(0, 8);
}

export function cat(r: RawRecord): string {
  return String(r['分類'] || r['主類別'] || '').trim();
}

export function sub(r: RawRecord): string {
  return String(r['子分類'] || '').trim();
}

export function project(r: RawRecord): string {
  return String(r['專案'] || '').trim();
}

export function notes(r: RawRecord): string {
  return String(r['備註'] || '').trim();
}

export function recordId(r: RawRecord): string {
  return String(r.id || r['Id'] || r.uid || r['uid'] || '').trim();
}

export function isSystemRecord(r: RawRecord): boolean {
  return cat(r) === 'SYSTEM';
}

export function isTransferRecord(r: RawRecord): boolean {
  return cat(r) === '轉帳' || Boolean(r['付款(轉出)'] && r['收款(轉入)']);
}

export function isPaidOnBehalfRecord(r: RawRecord): boolean {
  return cat(r) === '代付' || (cat(r) === '其他' && sub(r) === '代付');
}

export function isExpenseRecord(r: RawRecord): boolean {
  if (isSystemRecord(r) || isTransferRecord(r) || isPaidOnBehalfRecord(r)) return false;
  return Boolean(r['付款(轉出)'] && !r['收款(轉入)']);
}

export function isIncomeRecord(r: RawRecord): boolean {
  if (isSystemRecord(r) || isTransferRecord(r)) return false;
  return Boolean(r['收款(轉入)'] && !r['付款(轉出)']);
}

