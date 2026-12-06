/**
 * 財務健檢月份聚合（aggregateMonth／cache）。
 */
import type { BudgetGlobalConfig, TransformedRecord } from '../../types';
import { getProjectGroup } from '../budget/budgetService';
import {
  accumulateCashFlowSplit,
  emptyCashFlowSplit,
} from './cashFlowClassification';
import type { MonthlyAggregate } from './financialHealthTypes';
import {
  expenseAbs,
  inMonth,
  isExpense,
  isIncome,
  recordDate,
  roundMoney,
  toMonthKey,
} from './financialHealthHelpers';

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

export function aggregateMonth(
  rows: TransformedRecord[],
  target: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  cache?: Map<string, MonthlyAggregate>
): MonthlyAggregate {
  const cached = cache?.get(toMonthKey(target));
  if (cached) return cached;
  let income = 0;
  let expense = 0;
  let fixedExpense = 0;
  let variableExpense = 0;
  let expenseCount = 0;
  const categoryTotals: Record<string, number> = {};
  const incomeCategoryTotals: Record<string, number> = {};
  const cashFlowSplit = emptyCashFlowSplit();

  for (const r of rows) {
    const d = recordDate(r);
    if (isNaN(d.getTime()) || !inMonth(d, target)) continue;

    if (isIncome(r)) {
      const amt = expenseAbs(r);
      income += amt;
      const main = r['主類別'] || '其他';
      const sub = r['子類別'] || '';
      const source = incomeSourceLabel(main, sub);
      incomeCategoryTotals[source] = (incomeCategoryTotals[source] || 0) + amt;
      accumulateCashFlowSplit(cashFlowSplit, '收入', main, amt, sub);
    } else if (isExpense(r)) {
      const amt = expenseAbs(r);
      expense += amt;
      expenseCount += 1;
      const cat = r['主類別'] || '其他';
      categoryTotals[cat] = (categoryTotals[cat] || 0) + amt;
      accumulateCashFlowSplit(cashFlowSplit, '支出', cat, amt, r['子類別'] || '');
      if (isFixedExpense(r, config)) fixedExpense += amt;
      else variableExpense += amt;
    }
  }

  return {
    income: roundMoney(income),
    expense: roundMoney(expense),
    fixedExpense: roundMoney(fixedExpense),
    variableExpense: roundMoney(variableExpense),
    categoryTotals,
    incomeCategoryTotals: Object.fromEntries(
      Object.entries(incomeCategoryTotals).map(([k, v]) => [k, roundMoney(v)])
    ),
    expenseCount,
    cashFlowSplit: {
      livingIncome: roundMoney(cashFlowSplit.livingIncome),
      investmentIncome: roundMoney(cashFlowSplit.investmentIncome),
      livingExpense: roundMoney(cashFlowSplit.livingExpense),
      investmentExpense: roundMoney(cashFlowSplit.investmentExpense),
      livingNet: roundMoney(cashFlowSplit.livingNet),
      investmentNet: roundMoney(cashFlowSplit.investmentNet),
    },
  };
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


