/**
 * 財務健檢現金流與 Sankey。
 */
import type { BudgetGlobalConfig, RawRecord } from '../../types';
import { shiftMonth } from '../../utils/dateUtils';
import { getIncomeExpenseRows } from './financialHealthScope';
import {
  aggregateDateWindow,
  aggregateMonth,
  emptyMonthlyAggregate,
  HEALTH_DEFAULT_CONFIG,
  incomeSourceLabel,
  resolveHealthMonthView,
} from './financialHealthAggregate';
import {
  expenseAbs,
  inMonthOrWindow,
  isIncome,
  pctChange,
  recordDate,
  roundMoney,
  toMonthKey,
} from './financialHealthHelpers';
import type {
  CashFlowSplitMonth,
  CashflowMonth,
  CashflowSankey,
  CashflowSankeyColorKey,
  CashflowSankeyLink,
  CashflowSankeyNode,
  CashflowSankeySlice,
  CategoryShare,
  HealthScopeOptions,
  MonthlyAggregate,
} from './financialHealthTypes';
import { alignedElapsedWindow, comparisonElapsedDays } from './monthProgress';

// ─── Phase 2: Cashflow + structure ───

function monthOrEmpty(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig,
  scope?: HealthScopeOptions,
): MonthlyAggregate {
  const rows = getIncomeExpenseRows(records, scope);
  return resolveHealthMonthView(rows, targetMonth, config, scope)?.aggregate
    ?? emptyMonthlyAggregate();
}

export function computeCashflowMonth(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = HEALTH_DEFAULT_CONFIG,
  scope?: HealthScopeOptions
): CashflowMonth {
  const m = monthOrEmpty(records, targetMonth, config, scope);
  return {
    monthKey: toMonthKey(targetMonth),
    income: m.income,
    fixedExpense: m.fixedExpense,
    variableExpense: m.variableExpense,
    remainder: m.income - m.fixedExpense - m.variableExpense,
  };
}

/** 依分類分離生活 vs 投資現金流（不看專案欄） */
export function computeCashFlowSplitMonth(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = HEALTH_DEFAULT_CONFIG,
  scope?: HealthScopeOptions
): CashFlowSplitMonth {
  const m = monthOrEmpty(records, targetMonth, config, scope);
  const split = m.cashFlowSplit;
  return {
    monthKey: toMonthKey(targetMonth),
    income: m.income,
    fixedExpense: m.fixedExpense,
    variableExpense: m.variableExpense,
    remainder: m.income - m.fixedExpense - m.variableExpense,
    livingIncome: split.livingIncome,
    investmentIncome: split.investmentIncome,
    livingExpense: split.livingExpense,
    investmentExpense: split.investmentExpense,
    livingNet: split.livingNet,
    investmentNet: split.investmentNet,
  };
}

function sankeyIncomeSourceLabel(
  mainCategory: string,
  subCategory: string,
  project: string,
  splitProjects: Set<string> | null,
): string {
  const base = incomeSourceLabel(mainCategory, subCategory);
  if (!splitProjects?.has(project)) return base;
  if (base.includes('共享')) return base;
  if (base.includes('薪資')) return '共享薪資';
  return `${base}·共享`;
}


function pctOf(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return (part / whole) * 100;
}

/**
 * 收入 → 支出／儲蓄／結餘 的 Sankey 資料。
 * 支出側把投資支出獨立成「儲蓄·投資」，其餘生活支出拆固定／變動。
 */
export function computeCashflowSankey(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = HEALTH_DEFAULT_CONFIG,
  scope?: HealthScopeOptions
): CashflowSankey {
  const rows = getIncomeExpenseRows(records, scope);
  const view = resolveHealthMonthView(rows, targetMonth, config, scope);
  const m = view?.aggregate ?? emptyMonthlyAggregate();
  const dateWindow = view?.window ?? undefined;
  const income = m.income;
  const expense = m.expense;
  const investmentExpense = Math.min(m.cashFlowSplit.investmentExpense, expense);
  const livingExpense = Math.max(0, expense - investmentExpense);
  const fixedExpense = Math.min(m.fixedExpense, livingExpense);
  const variableExpense = Math.max(0, livingExpense - fixedExpense);
  const remainder = income - expense;
  const surplus = Math.max(0, remainder);
  const deficit = Math.max(0, -remainder);

  // 「全部」時把分帳專案的收入分開標；已篩個人或共享就不再加後綴
  const splitProjects = scope?.splitProjects?.length ? new Set(scope.splitProjects) : null;
  const distinguishShared = (!scope?.ownership || scope.ownership === 'all') && Boolean(splitProjects);

  const sourceTotals: Record<string, number> = {};
  if (distinguishShared) {
    for (const r of rows) {
      if (!isIncome(r)) continue;
      const d = recordDate(r);
      if (!inMonthOrWindow(d, targetMonth, dateWindow)) continue;
      const label = sankeyIncomeSourceLabel(
        r['主類別'] || '其他',
        r['子類別'] || '',
        r['專案'] || '',
        splitProjects,
      );
      sourceTotals[label] = (sourceTotals[label] || 0) + expenseAbs(r);
    }
  } else {
    for (const [label, amount] of Object.entries(m.incomeCategoryTotals)) {
      sourceTotals[label] = amount;
    }
  }

  const rankedSources = Object.entries(sourceTotals)
    .map(([label, amount]) => ({ label, amount: roundMoney(amount) }))
    .filter((item) => item.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const topSources = rankedSources.slice(0, 5);
  const otherAmount = rankedSources.slice(5).reduce((sum, item) => sum + item.amount, 0);
  const sourceSlices: CashflowSankeySlice[] = topSources.map((item, index) => ({
    id: `src-${index}-${item.label}`,
    label: item.label,
    amount: item.amount,
    pctOfIncome: pctOf(item.amount, income),
    colorKey: 'income',
  }));
  if (otherAmount > 0) {
    sourceSlices.push({
      id: 'src-other',
      label: '其他收入',
      amount: roundMoney(otherAmount),
      pctOfIncome: pctOf(otherAmount, income),
      colorKey: 'income',
    });
  }
  if (sourceSlices.length === 0 && income > 0) {
    sourceSlices.push({
      id: 'src-all',
      label: '收入',
      amount: income,
      pctOfIncome: 100,
      colorKey: 'income',
    });
  }

  const destinationDefs: Array<{
    id: string;
    label: string;
    amount: number;
    colorKey: CashflowSankeyColorKey;
  }> = [
    { id: 'dst-variable', label: '變動支出', amount: variableExpense, colorKey: 'variable' },
    { id: 'dst-fixed', label: '固定支出', amount: fixedExpense, colorKey: 'fixed' },
    { id: 'dst-invest', label: '儲蓄·投資', amount: investmentExpense, colorKey: 'invest' },
  ];
  if (surplus > 0) {
    destinationDefs.push({ id: 'dst-surplus', label: '結餘', amount: surplus, colorKey: 'surplus' });
  }
  if (deficit > 0) {
    destinationDefs.push({ id: 'dst-deficit', label: '超支', amount: deficit, colorKey: 'deficit' });
  }

  const destinations: CashflowSankeySlice[] = destinationDefs
    .filter((item) => item.amount > 0)
    .map((item) => ({
      ...item,
      pctOfIncome: pctOf(item.amount, Math.max(income, expense)),
    }));

  const nodes: CashflowSankeyNode[] = [
    ...sourceSlices.map((item) => ({
      id: item.id,
      label: item.label,
      amount: item.amount,
      kind: 'source' as const,
      colorKey: item.colorKey,
    })),
  ];

  if (income > 0) {
    nodes.push({
      id: 'hub-income',
      label: '收入',
      amount: income,
      kind: 'hub',
      colorKey: 'income',
    });
  }

  nodes.push(
    ...destinations.map((item) => ({
      id: item.id,
      label: item.label,
      amount: item.amount,
      kind: 'destination' as const,
      colorKey: item.colorKey,
    }))
  );

  const links: CashflowSankeyLink[] = [];
  if (income > 0) {
    for (const source of sourceSlices) {
      links.push({
        id: `link-${source.id}-hub`,
        sourceId: source.id,
        targetId: 'hub-income',
        amount: source.amount,
        colorKey: 'income',
      });
    }
    for (const destination of destinations) {
      // 超支無法從收入流出；改由視覺上從 hub 標示缺口，連結金額用 0 略過
      if (destination.id === 'dst-deficit') continue;
      const amount = Math.min(destination.amount, income);
      if (amount <= 0) continue;
      links.push({
        id: `link-hub-${destination.id}`,
        sourceId: 'hub-income',
        targetId: destination.id,
        amount,
        colorKey: destination.colorKey,
      });
    }
  }

  return {
    monthKey: toMonthKey(targetMonth),
    income,
    expense,
    livingExpense: roundMoney(livingExpense),
    investmentExpense: roundMoney(investmentExpense),
    remainder: roundMoney(remainder),
    expenseRatio: pctOf(expense, income),
    nodes,
    links,
    sources: sourceSlices,
    destinations,
  };
}

/**
 * 依資產頁帳戶範圍拆出個人／共享兩條流向（不受當前 ownership 影響）。
 * 分帳專案的收支仍以 50% 計入。
 */
export function computeCashflowSankeyLanes(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = HEALTH_DEFAULT_CONFIG,
  scope?: HealthScopeOptions
): { personal: CashflowSankey; shared: CashflowSankey } {
  const splitProjects = scope?.splitProjects ?? config.splitProjects;
  const projectScope: HealthScopeOptions = {
    excludedAccounts: scope?.excludedAccounts,
    excludedProjects: scope?.excludedProjects,
    excludeTravelProjects: scope?.excludeTravelProjects,
    projectLens: scope?.projectLens,
    splitProjects,
  };
  const unscopedRows = getIncomeExpenseRows(records, projectScope);

  const personal = computeCashflowSankey(records, targetMonth, config, {
    ...projectScope,
    ownership: 'personal',
    splitProjects,
    preparedRows: unscopedRows,
    scopeApplied: false,
  });

  const shared = computeCashflowSankey(records, targetMonth, config, {
    ...projectScope,
    ownership: 'shared',
    splitProjects,
    preparedRows: unscopedRows,
    scopeApplied: false,
  });

  return { personal, shared };
}

export function computeCashflowYear(
  records: RawRecord[],
  endMonth: Date,
  config: BudgetGlobalConfig = HEALTH_DEFAULT_CONFIG,
  months = 12,
  scope?: HealthScopeOptions
): CashflowMonth[] {
  const rows = getIncomeExpenseRows(records, scope);
  const out: CashflowMonth[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const t = shiftMonth(endMonth, -i);
    // 序列中的當月若未結束：用 MTD，避免預記未來日
    const m = resolveHealthMonthView(rows, t, config, scope)?.aggregate
      ?? aggregateMonth(rows, t, config, scope?.monthlyCache);
    out.push({
      monthKey: toMonthKey(t),
      income: m.income,
      fixedExpense: m.fixedExpense,
      variableExpense: m.variableExpense,
      remainder: m.income - m.fixedExpense - m.variableExpense,
    });
  }
  return out;
}

export function computeExpenseStructure(
  records: RawRecord[],
  targetMonth: Date,
  scope?: HealthScopeOptions
): CategoryShare[] {
  const rows = getIncomeExpenseRows(records, scope);
  const view = resolveHealthMonthView(rows, targetMonth, HEALTH_DEFAULT_CONFIG, scope);
  const curr = view?.aggregate ?? emptyMonthlyAggregate();
  const prevMonth = shiftMonth(targetMonth, -1);
  let prev: MonthlyAggregate;
  if (view?.progress.state === 'open') {
    const aligned = alignedElapsedWindow(
      prevMonth,
      comparisonElapsedDays(view.progress, prevMonth),
    );
    prev = aggregateDateWindow(rows, aligned.start, aligned.end, HEALTH_DEFAULT_CONFIG);
  } else {
    prev = aggregateMonth(rows, prevMonth, HEALTH_DEFAULT_CONFIG, scope?.monthlyCache);
  }
  const total = curr.expense || 1;

  return Object.entries(curr.categoryTotals)
    .map(([name, amount]) => {
      const prevAmount = prev.categoryTotals[name] || 0;
      return {
        name,
        amount: roundMoney(amount),
        pct: (amount / total) * 100,
        prevAmount: roundMoney(prevAmount),
        deltaPct: pctChange(amount, prevAmount),
      };
    })
    .sort((a, b) => b.amount - a.amount);
}


