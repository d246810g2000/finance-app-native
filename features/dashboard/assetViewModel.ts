import type { RawRecord } from '../../types';
import { convertAmountToTwd } from '../../services/core/parsing';
import { classifyStatsKind, normalizeTransaction } from '../../services/core/transactionNormalization';
import { incomeRule, splitFactor } from '../../services/ledger/incomeScope';
import { buildRecordIndex, selectRecordsByPeriod, type RecordIndex } from '../../services/core/recordIndex';

export interface AssetPeriodHistory {
  monthLabel: string;
  shortLabel: string;
  income: number;
  expense: number;
  rate: number;
  net: number;
  endBalance: number;
  /**
   * 這一期的實際淨現金流（所得 − 支出，含家庭總額、不折半）。
   * 排除期初餘額、代付與轉帳，所以可以直接加在實際總餘額上做預估。
   */
  cashNet: number;
  index: number;
}

export interface HistoricalPeriodsInput {
  records: RawRecord[];
  recordIndex?: RecordIndex;
  startDate: Date;
  endDate: Date;
  durationInDays: number;
  enabled: boolean;
  accountFilter?: string[] | null;
  endBalance?: number;
  /** 共同專案折半設定；首頁 KPI 與這張趨勢圖必須同口徑。 */
  splitProjects?: string[];
}

export function buildHistoricalPeriods(input: HistoricalPeriodsInput): AssetPeriodHistory[] {
  if (!input.enabled) return [];

  const results: AssetPeriodHistory[] = [];
  const oneDayMs = 24 * 60 * 60 * 1000;
  const durationMs = Math.max(1, input.durationInDays) * oneDayMs;
  let runningBalance = input.endBalance ?? 0;
  const recordIndex = input.recordIndex || buildRecordIndex(input.records);

  for (let index = 0; index < 12; index += 1) {
    const periodStart = new Date(input.startDate.getTime() - index * durationMs);
    const periodEnd = new Date(input.endDate.getTime() - index * durationMs);
    let income = 0;
    let expense = 0;
    let balanceNet = 0;
    let cashIncome = 0;
    let cashExpense = 0;

    const periodRecords = selectRecordsByPeriod(recordIndex, periodStart, periodEnd)
      .map(record => record.raw);
    for (const record of periodRecords) {
      const transaction = normalizeTransaction(record);
      if (transaction.dateKey === null) continue;

      const incomeAccount = transaction.incomeAccount || '';
      const expenseAccount = transaction.expenseAccount || '';
      const incomeInScope = Boolean(incomeAccount && (!input.accountFilter || input.accountFilter.includes(incomeAccount)));
      const expenseInScope = Boolean(expenseAccount && (!input.accountFilter || input.accountFilter.includes(expenseAccount)));
      const amountTwd = Math.round(convertAmountToTwd(record['金額'], record['幣別']));

      // 帳戶餘額跟著實際金流跑：代付、轉帳只要有一邊在範圍內就會改變餘額。
      if (incomeInScope) balanceNet += amountTwd;
      if (expenseInScope) balanceNet -= amountTwd;

      const statsKind = classifyStatsKind(transaction, incomeInScope, expenseInScope);
      if (!statsKind) continue;
      if (
        statsKind === 'income'
        && !incomeRule(transaction.category, transaction.subcategory ?? '').countsAsIncome
      ) continue;

      const factor = splitFactor(
        transaction.project ?? '',
        input.splitProjects ?? [],
        statsKind === 'income' ? incomeAccount : expenseAccount,
      );
      const attributedAmount = Math.round(amountTwd * factor);
      if (statsKind === 'income') {
        income += attributedAmount;
        cashIncome += amountTwd;
      } else {
        expense += attributedAmount;
        cashExpense += amountTwd;
      }
    }

    const rate = income > 0 ? ((income - expense) / income) * 100 : 0;
    const net = income - expense;
    let monthLabel = '';
    let shortLabel = '';
    if (input.durationInDays <= 31) {
      monthLabel = `${periodStart.getMonth() + 1}/${periodStart.getDate()} - ${periodEnd.getMonth() + 1}/${periodEnd.getDate()}`;
      shortLabel = `${periodStart.getMonth() + 1}/${periodStart.getDate()}`;
    } else if (input.durationInDays <= 92) {
      monthLabel = `${periodStart.getFullYear()}/${periodStart.getMonth() + 1} - ${periodEnd.getFullYear()}/${periodEnd.getMonth() + 1}`;
      shortLabel = `${periodStart.getMonth() + 1}/${periodEnd.getMonth() + 1}`;
    } else {
      monthLabel = `${periodStart.getFullYear()}/${periodStart.getMonth() + 1}`;
      shortLabel = `${periodStart.getFullYear()}`;
    }

    results.push({
      monthLabel: index === 0 ? '本期' : `過去 ${index} 期`,
      shortLabel,
      income,
      expense,
      rate,
      net,
      endBalance: runningBalance,
      cashNet: Math.round(cashIncome - cashExpense),
      index,
    });
    runningBalance -= balanceNet;
  }

  return results;
}
