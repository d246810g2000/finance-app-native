/**
 * 月報、成就與健檢頁一站式 dashboard。
 */
import { RawRecord, BudgetRule, BudgetGlobalConfig } from '../../types';
import { calculateBudgetStatus } from '../budget/budgetService';
import {
  applyHealthScope,
  filterRawRecordsByHealthOwnership,
  getIncomeExpenseRows,
} from './financialHealthScope';
import {
  aggregateMonth,
  buildMonthlyAggregateCache,
  HEALTH_DEFAULT_CONFIG,
} from './financialHealthAggregate';
import { pctChange, toMonthKey } from './financialHealthHelpers';
import { shiftMonth } from '../../utils/dateUtils';
import { monthAnalysisWindow } from './monthProgress';
import {
  computeCashFlowSplitMonth,
  computeCashflowMonth,
  computeCashflowSankey,
  computeCashflowSankeyLanes,
  computeCashflowYear,
  computeExpenseStructure,
} from './financialHealthSankey';
import type {
  Achievement,
  HealthScopeOptions,
  MonthlyReport,
} from './financialHealthTypes';
import {
  computeCategoryTrend,
  computeHealthScore,
  computeSavingsAnalysis,
  computeTopCategoryByMonth,
  listMainCategories,
  savingsRate,
  topCategory,
} from './financialHealthScore';
import { evaluateHealthRules } from './financialHealthRules';
import { computeBehaviorStats } from './financialHealthBehavior';
import {
  detectRecurringChargesFromRows,
  getUpcomingPayments,
} from './recurringCharges';
import { isExpense } from './financialHealthHelpers';

const DEFAULT_CONFIG = HEALTH_DEFAULT_CONFIG;

function detectRecurringCharges(records: RawRecord[], scope?: HealthScopeOptions) {
  const rows = getIncomeExpenseRows(records, scope).filter(isExpense);
  return detectRecurringChargesFromRows(records, rows);
}

export function buildMonthlyReport(
  records: RawRecord[],
  targetMonth: Date,
  scope?: HealthScopeOptions
): MonthlyReport {
  const rows = getIncomeExpenseRows(records, scope);
  const curr = aggregateMonth(rows, targetMonth, DEFAULT_CONFIG, scope?.monthlyCache);
  const prev = aggregateMonth(rows, shiftMonth(targetMonth, -1), DEFAULT_CONFIG, scope?.monthlyCache);
  const net = curr.income - curr.expense;
  const prevNet = prev.income - prev.expense;
  const top = topCategory(curr.categoryTotals);

  return {
    monthKey: toMonthKey(targetMonth),
    income: curr.income,
    expense: curr.expense,
    net,
    incomeDeltaPct: pctChange(curr.income, prev.income),
    expenseDeltaPct: pctChange(curr.expense, prev.expense),
    netDeltaPct: pctChange(net, prevNet),
    topCategory: top.name,
    savingsRate: savingsRate(curr.income, curr.expense),
  };
}

export function evaluateAchievements(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  budgets: BudgetRule[] = [],
  scope?: HealthScopeOptions
): Achievement[] {
  const asOf = scope?.asOf ?? new Date();
  const analysis = monthAnalysisWindow(targetMonth, asOf);
  /** 完整月成就：開月／未來月不解鎖，避免 MTD 提前達標。 */
  const monthClosed = analysis?.progress.state === 'closed';

  const rows = getIncomeExpenseRows(records, scope);
  const curr = aggregateMonth(rows, targetMonth, config, scope?.monthlyCache);
  const prev = aggregateMonth(rows, shiftMonth(targetMonth, -1), config, scope?.monthlyCache);
  const prev2 = aggregateMonth(rows, shiftMonth(targetMonth, -2), config, scope?.monthlyCache);
  const rate = savingsRate(curr.income, curr.expense);
  const net = curr.income - curr.expense;
  const prevNet = prev.income - prev.expense;
  const prev2Net = prev2.income - prev2.expense;

  const overBudget = budgets.length > 0 && calculateBudgetStatus(
    filterRawRecordsByHealthOwnership(records, scope),
    budgets,
    targetMonth,
    config,
  ).dailyStatuses.some((status) => status.status === 'exceeded');

  const yearSavings = computeSavingsAnalysis(records, targetMonth, 12, scope);
  const isBestSavings =
    yearSavings.best !== null &&
    yearSavings.best.monthKey === toMonthKey(targetMonth) &&
    yearSavings.best.savingsRate !== null;

  return [
    {
      id: 'pos-cashflow-3m',
      title: '連續 3 個月正現金流',
      detail: monthClosed ? '收入持續大於支出' : '待月份結束後判定',
      unlocked: monthClosed && net > 0 && prevNet > 0 && prev2Net > 0,
    },
    {
      id: 'savings-30',
      title: '儲蓄率達 30%',
      detail: !monthClosed
        ? '待月份結束後判定'
        : rate !== null ? `本月 ${rate.toFixed(1)}%` : '本月無足夠收入資料',
      unlocked: monthClosed && rate !== null && rate >= 30,
    },
    {
      id: 'no-overspend',
      title: '本月沒有超支',
      detail: !monthClosed
        ? '待月份結束後判定'
        : budgets.length ? '所有預算類別皆未超限' : '尚未設定預算（視為未解鎖條件）',
      unlocked: monthClosed && budgets.length > 0 && !overBudget && curr.expense > 0,
    },
    {
      id: 'best-savings-year',
      title: '近一年最佳儲蓄月',
      detail: !monthClosed
        ? '待月份結束後判定'
        : yearSavings.best
          ? `最佳：${yearSavings.best.monthKey}（${yearSavings.best.savingsRate?.toFixed(1)}%）`
          : '資料不足',
      unlocked: monthClosed && !!isBestSavings,
    },
  ];
}

/** 一站式：健檢頁需要的聚合結果 */
export function buildHealthDashboard(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  budgets: BudgetRule[] = [],
  scope?: HealthScopeOptions
) {
  // 原始資料只轉換一次；各區塊直到 UI 實際讀取時才計算。
  const preparedRows = scope?.preparedRows ?? getIncomeExpenseRows(records, {
    splitProjects: scope?.splitProjects ?? config.splitProjects,
  });
  const scopedRows = applyHealthScope(preparedRows, {
    ...scope,
    preparedRows: undefined,
    monthlyCache: undefined,
    scopeApplied: false,
  });
  const monthlyCache = buildMonthlyAggregateCache(scopedRows, config);
  const preparedScope: HealthScopeOptions = {
    ...scope,
    basePreparedRows: preparedRows,
    preparedRows: scopedRows,
    scopeApplied: true,
    monthlyCache,
  };
  const lazy = <T>(factory: () => T) => {
    let initialized = false;
    let value: T;
    return () => {
      if (!initialized) {
        value = factory();
        initialized = true;
      }
      return value;
    };
  };

  const health = lazy(() => computeHealthScore(records, targetMonth, config, budgets, preparedScope));
  const cashflow = lazy(() => computeCashflowMonth(records, targetMonth, config, preparedScope));
  const cashFlowSplit = lazy(() => computeCashFlowSplitMonth(records, targetMonth, config, preparedScope));
  const cashflowSankey = lazy(() => computeCashflowSankey(records, targetMonth, config, preparedScope));
  const cashflowSankeyLanes = lazy(() => computeCashflowSankeyLanes(records, targetMonth, config, {
    ...scope,
    preparedRows: preparedRows,
    scopeApplied: false,
    monthlyCache: undefined,
  }));
  const cashflowYear = lazy(() => computeCashflowYear(records, targetMonth, config, 12, preparedScope));
  const structure = lazy(() => computeExpenseStructure(records, targetMonth, preparedScope));
  const savings = lazy(() => computeSavingsAnalysis(records, targetMonth, 12, preparedScope));
  const categories = lazy(() => listMainCategories(records, targetMonth, 12, preparedScope));
  const topByMonth = lazy(() => computeTopCategoryByMonth(records, targetMonth, 12, preparedScope));
  const insights = lazy(() => evaluateHealthRules(records, targetMonth, config, budgets, preparedScope));
  const recurring = lazy(() => detectRecurringCharges(records, preparedScope));
  const upcoming = lazy(() => getUpcomingPayments(recurring(), new Date()));
  const behavior = lazy(() => computeBehaviorStats(records, targetMonth, preparedScope));
  const report = lazy(() => buildMonthlyReport(records, targetMonth, preparedScope));
  const achievements = lazy(() => evaluateAchievements(records, targetMonth, config, budgets, preparedScope));
  const categoryTrends = lazy(() => categories().slice(0, 3).map((category) => ({
    category,
    points: computeCategoryTrend(records, category, targetMonth, 12, preparedScope),
  })));

  return {
    get health() { return health(); },
    get cashflow() { return cashflow(); },
    get cashFlowSplit() { return cashFlowSplit(); },
    get cashflowSankey() { return cashflowSankey(); },
    get cashflowSankeyPersonal() { return cashflowSankeyLanes().personal; },
    get cashflowSankeyShared() { return cashflowSankeyLanes().shared; },
    get cashflowYear() { return cashflowYear(); },
    get structure() { return structure(); },
    get savings() { return savings(); },
    get categories() { return categories(); },
    get categoryTrends() { return categoryTrends(); },
    get topByMonth() { return topByMonth(); },
    get insights() { return insights(); },
    get recurring() { return recurring(); },
    get upcoming() { return upcoming(); },
    get behavior() { return behavior(); },
    get report() { return report(); },
    get achievements() { return achievements(); },
  };
}
