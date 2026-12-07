/**
 * 現金流預測統一帳戶範圍：實際現金口徑（不折半、不套 Health 專案受益）。
 */
import type { RawRecord } from '../../types';

export type ForecastScope = {
  accountFilter?: readonly string[] | null;
  excludedAccounts?: readonly string[];
};

export function recordTouchesForecastScope(
  record: RawRecord,
  scope: ForecastScope,
): boolean {
  const excluded = new Set(scope.excludedAccounts ?? []);
  const pay = String(record['付款(轉出)'] || '').trim();
  const recv = String(record['收款(轉入)'] || '').trim();
  if ((pay && excluded.has(pay)) || (recv && excluded.has(recv))) return false;
  if (!scope.accountFilter) return true;
  return Boolean(
    (pay && scope.accountFilter.includes(pay))
    || (recv && scope.accountFilter.includes(recv)),
  );
}

export function filterRecordsForForecast(
  records: RawRecord[],
  scope: ForecastScope,
): RawRecord[] {
  return records.filter((row) => recordTouchesForecastScope(row, scope));
}
