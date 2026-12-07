/**
 * 現金流預測用：最近 N 個「完整曆月」的收入／支出月均。
 * 與首頁日期區間解耦；金額用實際現金口徑（不折半）。
 */
import type { RawRecord } from '../../types';
import { convertAmountToTwd } from '../core/parsing';
import { buildRecordIndex, selectRecordsByPeriod, type RecordIndex } from '../core/recordIndex';
import { classifyStatsKind, normalizeTransaction } from '../core/transactionNormalization';
import { incomeRule } from '../ledger/incomeScope';
import { monthProgress } from '../health/monthProgress';
import { shiftMonth } from '../../utils/dateUtils';
import type { ForecastScope } from './forecastScope';
import { recordTouchesForecastScope } from './forecastScope';

export type ClosedMonthAverageResult = {
  avgIncome: number;
  avgExpense: number;
  sampleMonths: number;
  monthKeys: string[];
};

export type ClosedMonthAverageInput = {
  records: RawRecord[];
  recordIndex?: RecordIndex;
  asOf: Date;
  /** 預設 6；上限 12 */
  months?: number;
  accountFilter?: readonly string[] | null;
  excludedAccounts?: readonly string[];
};

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function sumMonthCash(
  recordIndex: RecordIndex,
  month: Date,
  scope: ForecastScope,
): { income: number; expense: number } {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999);
  const accountFilter = scope.accountFilter;
  let income = 0;
  let expense = 0;
  for (const indexed of selectRecordsByPeriod(recordIndex, start, end)) {
    const record = indexed.raw;
    if (!recordTouchesForecastScope(record, scope)) continue;
    const transaction = normalizeTransaction(record);
    if (transaction.dateKey === null) continue;
    const incomeAccount = transaction.incomeAccount || '';
    const expenseAccount = transaction.expenseAccount || '';
    const incomeInScope = Boolean(
      incomeAccount && (!accountFilter || accountFilter.includes(incomeAccount)),
    );
    const expenseInScope = Boolean(
      expenseAccount && (!accountFilter || accountFilter.includes(expenseAccount)),
    );
    const statsKind = classifyStatsKind(transaction, incomeInScope, expenseInScope);
    if (!statsKind) continue;
    if (
      statsKind === 'income'
      && !incomeRule(transaction.category, transaction.subcategory ?? '').countsAsIncome
    ) {
      continue;
    }
    const amountTwd = Math.round(convertAmountToTwd(record['金額'], record['幣別']));
    if (statsKind === 'income') income += amountTwd;
    else expense += amountTwd;
  }
  return { income, expense };
}

export function averageClosedMonthIncomeExpense(
  input: ClosedMonthAverageInput,
): ClosedMonthAverageResult {
  const want = Math.max(1, Math.min(12, input.months ?? 6));
  const asOf = input.asOf;
  const thisMonth = new Date(asOf.getFullYear(), asOf.getMonth(), 1);
  const progress = monthProgress(thisMonth, asOf);
  const lastClosed = progress.state === 'closed' ? thisMonth : shiftMonth(thisMonth, -1);

  const recordIndex = input.recordIndex ?? buildRecordIndex(input.records);
  const scope: ForecastScope = {
    accountFilter: input.accountFilter,
    excludedAccounts: input.excludedAccounts,
  };
  const monthKeys: string[] = [];
  let incomeSum = 0;
  let expenseSum = 0;
  // 往回掃最多 24 個月，只平均「有收支活動」的關閉月，避免無資料月當 0
  const lookback = Math.max(want * 4, 24);
  for (let i = 0; i < lookback && monthKeys.length < want; i += 1) {
    const month = shiftMonth(lastClosed, -i);
    const { income, expense } = sumMonthCash(recordIndex, month, scope);
    if (income === 0 && expense === 0) continue;
    incomeSum += income;
    expenseSum += expense;
    monthKeys.push(monthKey(month));
  }

  const sampleMonths = monthKeys.length;
  return {
    avgIncome: sampleMonths ? Math.round(incomeSum / sampleMonths) : 0,
    avgExpense: sampleMonths ? Math.round(expenseSum / sampleMonths) : 0,
    sampleMonths,
    monthKeys,
  };
}
