/**
 * 財務健檢月份聚合（aggregateMonth／cache）。
 */
import type { BudgetGlobalConfig, TransformedRecord } from '../../types';
import { getProjectGroup } from '../budget/budgetService';
import {
  accumulateCashFlowSplit,
  emptyCashFlowSplit,
} from './cashFlowClassification';
import type { HealthScopeOptions, MonthlyAggregate } from './financialHealthTypes';
import {
  expenseAbs,
  inMonth,
  isExpense,
  isIncome,
  recordDate,
  roundMoney,
  toMonthKey,
  type DateWindow,
} from './financialHealthHelpers';
import { monthAnalysisWindow, type MonthProgress } from './monthProgress';

export const HEALTH_DEFAULT_CONFIG: BudgetGlobalConfig = {
  includedProjects: [],
  splitProjects: [],
  projectGroups: {},
};

const DEFAULT_CONFIG = HEALTH_DEFAULT_CONFIG;

export function isFixedExpense(r: TransformedRecord, config: BudgetGlobalConfig): boolean {
  return getProjectGroup(r['專案'] || '', config) === 'fixed';
}

/** 收入流向左側標籤：寬類別優先用子類別（薪資／利息等） */
export function incomeSourceLabel(mainCategory: string, subCategory: string): string {
  const main = (mainCategory || '').trim();
  const sub = (subCategory || '').trim();
  if ((main === '一般收入' || main === '投資收入') && sub) return sub;
  if (main) return main;
  return sub || '其他';
}

/**
 * 「全部」視圖下，把分帳專案的收入拆成獨立來源。
 * 例如公司薪資同時標正常開銷與共同開銷 →「公司薪資」與「共享薪資」。
 */
export function emptyMonthlyAggregate(): MonthlyAggregate {
  return {
    income: 0,
    expense: 0,
    fixedExpense: 0,
    variableExpense: 0,
    categoryTotals: {},
    incomeCategoryTotals: {},
    expenseCount: 0,
    cashFlowSplit: emptyCashFlowSplit(),
  };
}

function finalizeAggregate(partial: {
  income: number;
  expense: number;
  fixedExpense: number;
  variableExpense: number;
  expenseCount: number;
  categoryTotals: Record<string, number>;
  incomeCategoryTotals: Record<string, number>;
  cashFlowSplit: ReturnType<typeof emptyCashFlowSplit>;
}): MonthlyAggregate {
  return {
    income: roundMoney(partial.income),
    expense: roundMoney(partial.expense),
    fixedExpense: roundMoney(partial.fixedExpense),
    variableExpense: roundMoney(partial.variableExpense),
    categoryTotals: partial.categoryTotals,
    incomeCategoryTotals: Object.fromEntries(
      Object.entries(partial.incomeCategoryTotals).map(([k, v]) => [k, roundMoney(v)]),
    ),
    expenseCount: partial.expenseCount,
    cashFlowSplit: {
      livingIncome: roundMoney(partial.cashFlowSplit.livingIncome),
      investmentIncome: roundMoney(partial.cashFlowSplit.investmentIncome),
      livingExpense: roundMoney(partial.cashFlowSplit.livingExpense),
      investmentExpense: roundMoney(partial.cashFlowSplit.investmentExpense),
      livingNet: roundMoney(partial.cashFlowSplit.livingNet),
      investmentNet: roundMoney(partial.cashFlowSplit.investmentNet),
    },
  };
}

/** 單列累加進聚合（月份與任意日期窗共用）。 */
function accumulateAggregateRow(
  partial: {
    income: number;
    expense: number;
    fixedExpense: number;
    variableExpense: number;
    expenseCount: number;
    categoryTotals: Record<string, number>;
    incomeCategoryTotals: Record<string, number>;
    cashFlowSplit: ReturnType<typeof emptyCashFlowSplit>;
  },
  row: TransformedRecord,
  config: BudgetGlobalConfig,
): void {
  if (isIncome(row)) {
    const amt = expenseAbs(row);
    partial.income += amt;
    const main = row['主類別'] || '其他';
    const sub = row['子類別'] || '';
    const source = incomeSourceLabel(main, sub);
    partial.incomeCategoryTotals[source] = (partial.incomeCategoryTotals[source] || 0) + amt;
    accumulateCashFlowSplit(partial.cashFlowSplit, '收入', main, amt, sub);
    return;
  }
  if (isExpense(row)) {
    const amt = expenseAbs(row);
    partial.expense += amt;
    partial.expenseCount += 1;
    const cat = row['主類別'] || '其他';
    partial.categoryTotals[cat] = (partial.categoryTotals[cat] || 0) + amt;
    accumulateCashFlowSplit(partial.cashFlowSplit, '支出', cat, amt, row['子類別'] || '');
    if (isFixedExpense(row, config)) partial.fixedExpense += amt;
    else partial.variableExpense += amt;
  }
}

export type HealthMonthView = {
  aggregate: MonthlyAggregate;
  progress: MonthProgress;
  /** 開月分析窗；關閉月為 null */
  window: DateWindow | null;
  asOf: Date;
};

/**
 * 健檢畫面本月聚合：未來月 null；開月 MTD；關閉月整月（可用 cache）。
 */
export function resolveHealthMonthView(
  rows: TransformedRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  scope?: HealthScopeOptions,
): HealthMonthView | null {
  const asOf = scope?.asOf ?? new Date();
  const analysis = monthAnalysisWindow(targetMonth, asOf);
  if (!analysis) return null;
  if (analysis.progress.state === 'open') {
    const window: DateWindow = { start: analysis.start, end: analysis.end };
    return {
      aggregate: aggregateDateWindow(rows, window.start, window.end, config),
      progress: analysis.progress,
      window,
      asOf,
    };
  }
  return {
    aggregate: aggregateMonth(rows, targetMonth, config, scope?.monthlyCache),
    progress: analysis.progress,
    window: null,
    asOf,
  };
}

/**
 * 任意日期區間聚合。比較類 MTD 必須走此函式，禁止讀整月 monthlyCache。
 * 含 start／end 當日（以本地日曆毫秒比較）。
 */
export function aggregateDateWindow(
  rows: TransformedRecord[],
  start: Date,
  end: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
): MonthlyAggregate {
  const startMs = start.getTime();
  const endMs = end.getTime();
  const partial = {
    income: 0,
    expense: 0,
    fixedExpense: 0,
    variableExpense: 0,
    expenseCount: 0,
    categoryTotals: {} as Record<string, number>,
    incomeCategoryTotals: {} as Record<string, number>,
    cashFlowSplit: emptyCashFlowSplit(),
  };

  for (const row of rows) {
    const d = recordDate(row);
    if (isNaN(d.getTime())) continue;
    const t = d.getTime();
    if (t < startMs || t > endMs) continue;
    accumulateAggregateRow(partial, row, config);
  }

  return finalizeAggregate(partial);
}

export function aggregateMonth(
  rows: TransformedRecord[],
  target: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  cache?: Map<string, MonthlyAggregate>,
): MonthlyAggregate {
  const cached = cache?.get(toMonthKey(target));
  if (cached) return cached;

  const partial = {
    income: 0,
    expense: 0,
    fixedExpense: 0,
    variableExpense: 0,
    expenseCount: 0,
    categoryTotals: {} as Record<string, number>,
    incomeCategoryTotals: {} as Record<string, number>,
    cashFlowSplit: emptyCashFlowSplit(),
  };

  for (const r of rows) {
    const d = recordDate(r);
    if (isNaN(d.getTime()) || !inMonth(d, target)) continue;
    accumulateAggregateRow(partial, r, config);
  }

  return finalizeAggregate(partial);
}

export function buildMonthlyAggregateCache(
  rows: TransformedRecord[],
  config: BudgetGlobalConfig = DEFAULT_CONFIG
): Map<string, MonthlyAggregate> {
  const cache = new Map<string, MonthlyAggregate>();

  for (const row of rows) {
    const date = recordDate(row);
    if (isNaN(date.getTime())) continue;
    const key = toMonthKey(date);
    let month = cache.get(key);
    if (!month) {
      month = emptyMonthlyAggregate();
      cache.set(key, month);
    }

    if (isIncome(row)) {
      const amount = expenseAbs(row);
      month.income += amount;
      const main = row['主類別'] || '其他';
      const sub = row['子類別'] || '';
      const source = incomeSourceLabel(main, sub);
      month.incomeCategoryTotals[source] = (month.incomeCategoryTotals[source] || 0) + amount;
      accumulateCashFlowSplit(
        month.cashFlowSplit,
        '收入',
        main,
        amount,
        sub,
      );
    } else if (isExpense(row)) {
      const amount = expenseAbs(row);
      month.expense += amount;
      month.expenseCount += 1;
      const category = row['主類別'] || '其他';
      month.categoryTotals[category] = (month.categoryTotals[category] || 0) + amount;
      accumulateCashFlowSplit(month.cashFlowSplit, '支出', category, amount, row['子類別'] || '');
      if (isFixedExpense(row, config)) month.fixedExpense += amount;
      else month.variableExpense += amount;
    }
  }

  for (const month of cache.values()) {
    month.income = roundMoney(month.income);
    month.expense = roundMoney(month.expense);
    month.fixedExpense = roundMoney(month.fixedExpense);
    month.variableExpense = roundMoney(month.variableExpense);
    month.incomeCategoryTotals = Object.fromEntries(
      Object.entries(month.incomeCategoryTotals).map(([k, v]) => [k, roundMoney(v)])
    );
    month.cashFlowSplit = {
      livingIncome: roundMoney(month.cashFlowSplit.livingIncome),
      investmentIncome: roundMoney(month.cashFlowSplit.investmentIncome),
      livingExpense: roundMoney(month.cashFlowSplit.livingExpense),
      investmentExpense: roundMoney(month.cashFlowSplit.investmentExpense),
      livingNet: roundMoney(month.cashFlowSplit.livingNet),
      investmentNet: roundMoney(month.cashFlowSplit.investmentNet),
    };
  }
  return cache;
}


