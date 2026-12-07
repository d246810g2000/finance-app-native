/**
 * 健檢分數與儲蓄／分類趨勢。
 */
import { RawRecord, BudgetRule, BudgetGlobalConfig, TransformedRecord } from '../../types';
import { calculateBudgetStatus, getProjectGroup } from '../budget/budgetService';
import {
  classifyCashFlowBucket,
  isInvestmentFeeExpense,
} from './cashFlowClassification';
import {
  filterRawRecordsByHealthOwnership,
  getIncomeExpenseRows,
} from './financialHealthScope';
import {
  aggregateDateWindow,
  aggregateMonth,
  emptyMonthlyAggregate,
  HEALTH_DEFAULT_CONFIG,
  isFixedExpense,
  resolveHealthMonthView,
} from './financialHealthAggregate';
import {
  expenseAbs,
  filterRawRecordsByDateWindow,
  inMonthOrWindow,
  isExpense,
  isIncome,
  recordDate,
  roundMoney,
  toMonthKey,
  type DateWindow,
} from './financialHealthHelpers';
import { shiftMonth } from '../../utils/dateUtils';
import type {
  CategoryTrendPoint,
  HealthScopeOptions,
  HealthScoreBreakdown,
  HealthScoreResult,
  SavingsAnalysis,
  SavingsMonth,
} from './financialHealthTypes';
import { HEALTH_SCORE_WEIGHTS } from './financialHealthTypes';
import {
  alignedElapsedWindow,
  monthAnalysisWindow,
  type MonthProgress,
} from './monthProgress';

const DEFAULT_CONFIG = HEALTH_DEFAULT_CONFIG;

export function savingsRate(income: number, expense: number): number | null {
  if (income <= 0) return null;
  return ((income - expense) / income) * 100;
}

export function topCategory(categoryTotals: Record<string, number>): { name: string | null; amount: number } {
  let name: string | null = null;
  let amount = 0;
  for (const [k, v] of Object.entries(categoryTotals)) {
    if (v > amount) {
      amount = v;
      name = k;
    }
  }
  return { name, amount: roundMoney(amount) };
}

// ─── Phase 1: Health score ───

/** 住房／固定負擔專案：日常模式仍應計入房貸 */
const HOUSING_BURDEN_PROJECTS = new Set(['房屋購置', '住家支出']);

export function isHousingBurdenExpense(r: TransformedRecord, config: BudgetGlobalConfig): boolean {
  const project = (r['專案'] || '').trim();
  if (HOUSING_BURDEN_PROJECTS.has(project)) return true;
  return getProjectGroup(project, config) === 'fixed';
}

function scoreLivingSurplus(livingIncome: number, livingNet: number): number {
  if (livingIncome <= 0) return livingNet >= 0 ? 12 : 0;
  const rate = (livingNet / livingIncome) * 100;
  if (rate >= 20) return HEALTH_SCORE_WEIGHTS.livingSurplus;
  if (rate >= 10) return 18;
  if (rate >= 0) return 10;
  if (rate >= -10) return 4;
  return 0;
}

const SCORE_BASELINE_MONTHS = 6;

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * 進行中的月份：固定支出照實算，其餘生活支出依已過天數推成整月。
 * 開月必須傳分析窗，避免預記未來日灌進外推。
 */
function referenceLivingExpense(
  rows: TransformedRecord[],
  target: Date,
  config: BudgetGlobalConfig,
  progress: MonthProgress,
  window?: DateWindow,
): number {
  let fixed = 0;
  let variable = 0;
  for (const row of rows) {
    const date = recordDate(row);
    if (!inMonthOrWindow(date, target, window) || !isExpense(row)) continue;
    if (classifyCashFlowBucket(row['記錄類型'], row['主類別'] || '', row['子類別'] || '') !== 'living') continue;
    const amount = expenseAbs(row);
    if (isFixedExpense(row, config)) fixed += amount;
    else variable += amount;
  }
  const scale =
    progress.state === 'open' && progress.elapsed > 0 ? progress.total / progress.elapsed : 1;
  return roundMoney(fixed + variable * scale);
}

/** 投資收入＋實質投入。手續費、轉帳費不算。開月請傳分析窗，避免整月未來日。 */
export function investmentContribution(
  rows: TransformedRecord[],
  target: Date,
  window?: DateWindow,
): number {
  let total = 0;
  for (const row of rows) {
    const date = recordDate(row);
    if (!inMonthOrWindow(date, target, window)) continue;
    const main = row['主類別'] || '';
    const sub = row['子類別'] || '';
    if (classifyCashFlowBucket(row['記錄類型'], main, sub) !== 'investment') continue;
    if (isIncome(row)) total += expenseAbs(row);
    else if (isExpense(row) && !isInvestmentFeeExpense(main, sub)) total += expenseAbs(row);
  }
  return roundMoney(total);
}

function scoreStability(current: number, previous: number): number {
  if (previous <= 0) return 12;
  const ratio = current / previous;
  if (ratio <= 1.15) return HEALTH_SCORE_WEIGHTS.stability;
  if (ratio <= 1.3) return 14;
  if (ratio <= 1.5) return 8;
  return 4;
}

function scoreBudgetDiscipline(
  statuses: Array<{ status: 'safe' | 'warning' | 'danger' | 'exceeded' }>,
): number {
  const max = HEALTH_SCORE_WEIGHTS.spendControl;
  let exceededCount = 0;
  let warned = false;
  for (const status of statuses) {
    if (status.status === 'exceeded') exceededCount += 1;
    else if (status.status === 'danger' || status.status === 'warning') warned = true;
  }
  if (exceededCount >= 2) return 0;
  if (exceededCount === 1) return 4;
  if (warned) return 10;
  return max;
}

function scoreSpendControl(current: number, baseline: number[]): number {
  const max = HEALTH_SCORE_WEIGHTS.spendControl;
  const priors = baseline.filter((n) => n > 0);
  if (!priors.length) return 14;
  const mid = median(priors);
  if (mid <= 0) return 14;
  const ratio = current / mid;
  if (ratio <= 1.1) return max;
  if (ratio <= 1.3) return 12;
  if (ratio <= 1.5) return 6;
  return 0;
}

function scoreHousingBurden(burdenExpense: number, livingIncome: number): number {
  const max = HEALTH_SCORE_WEIGHTS.housingBurden;
  if (livingIncome <= 0) return burdenExpense > 0 ? 6 : 8;
  const ratio = burdenExpense / livingIncome;
  if (ratio < 0.2) return max;
  if (ratio < 0.35) return 10;
  if (ratio < 0.5) return 5;
  return 1;
}

function scoreInvestmentHabit(contribution: number, livingIncome: number): number {
  const max = HEALTH_SCORE_WEIGHTS.investmentHabit;
  if (livingIncome <= 0) return contribution > 0 ? 10 : 0;
  const rate = contribution / livingIncome;
  if (rate >= 0.1) return max;
  if (rate >= 0.05) return 14;
  if (rate >= 0.02) return 8;
  if (rate > 0) return 4;
  return 0;
}

/** 依專案歸屬與分帳過濾，不排除資本專案（住房負擔用） */
export function getAccountScopedRows(
  records: RawRecord[],
  scope?: HealthScopeOptions,
): TransformedRecord[] {
  return getIncomeExpenseRows(records, {
    ownership: scope?.ownership,
    excludedAccounts: scope?.excludedAccounts,
    splitProjects: scope?.splitProjects,
    preparedRows: scope?.basePreparedRows,
    scopeApplied: false,
  });
}

export function sumHousingBurdenInMonth(
  rows: TransformedRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig,
  window?: DateWindow,
): number {
  let total = 0;
  for (const r of rows) {
    if (!isExpense(r)) continue;
    const d = recordDate(r);
    if (!inMonthOrWindow(d, targetMonth, window)) continue;
    if (!isHousingBurdenExpense(r, config)) continue;
    total += expenseAbs(r);
  }
  return roundMoney(total);
}

/**
 * 健檢用預算 spent：ownership 過濾後，開月再裁到分析窗。
 * 限額不縮放；不傳 RecordIndex，避免全戶 index 回灌。
 */
export function budgetRecordsForHealthScore(
  records: RawRecord[],
  scope: HealthScopeOptions | undefined,
  window?: DateWindow,
): RawRecord[] {
  const scoped = filterRawRecordsByHealthOwnership(records, scope);
  return window ? filterRawRecordsByDateWindow(scoped, window) : scoped;
}

function emptyHealthScoreResult(targetMonth: Date): HealthScoreResult {
  return {
    score: null,
    insufficientData: true,
    breakdown: {
      livingSurplus: 0,
      stability: 0,
      spendControl: 0,
      housingBurden: 0,
      investmentHabit: 0,
    },
    kpi: {
      income: 0,
      expense: 0,
      net: 0,
      savingsRate: null,
      netVsPrevMonth: 0,
      topExpenseCategory: null,
      topExpenseAmount: 0,
    },
    monthKey: toMonthKey(targetMonth),
  };
}

export function computeHealthScore(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  budgets: BudgetRule[] = [],
  scope?: HealthScopeOptions
): HealthScoreResult {
  const asOf = scope?.asOf ?? new Date();
  const analysis = monthAnalysisWindow(targetMonth, asOf);
  // 未來月：不產正常分數（即使有預記交易）
  if (!analysis) return emptyHealthScoreResult(targetMonth);

  const openWindow: DateWindow | undefined =
    analysis.progress.state === 'open'
      ? { start: analysis.start, end: analysis.end }
      : undefined;

  const rows = getIncomeExpenseRows(records, scope);
  const progress = analysis.progress;
  /** KPI／實際比較：開月用分析窗；關閉月可用整月 cache。 */
  const kpiCurr = openWindow
    ? aggregateDateWindow(rows, openWindow.start, openWindow.end, config)
    : aggregateMonth(rows, targetMonth, config, scope?.monthlyCache);
  const prevMonth = shiftMonth(targetMonth, -1);
  const prevCompareWindow = openWindow
    ? alignedElapsedWindow(prevMonth, progress.elapsed)
    : undefined;
  const kpiPrev = prevCompareWindow
    ? aggregateDateWindow(rows, prevCompareWindow.start, prevCompareWindow.end, config)
    : aggregateMonth(rows, prevMonth, config, scope?.monthlyCache);

  const top = topCategory(kpiCurr.categoryTotals);
  const rate = savingsRate(kpiCurr.income, kpiCurr.expense);
  const net = kpiCurr.income - kpiCurr.expense;
  const livingIncomeMtd = kpiCurr.cashFlowSplit.livingIncome;
  const livingNetMtd = kpiCurr.cashFlowSplit.livingNet;
  /** 穩定度／控管：開月外推整月生活支出，對比上月完整月。 */
  const livingForScore = referenceLivingExpense(
    rows, targetMonth, config, progress, openWindow,
  );
  const baselineLiving: number[] = [];
  for (let i = SCORE_BASELINE_MONTHS; i >= 1; i--) {
    baselineLiving.push(
      aggregateMonth(rows, shiftMonth(targetMonth, -i), config, scope?.monthlyCache).cashFlowSplit.livingExpense,
    );
  }
  // 推估整月 vs 上月完整月（禁止拿上月 MTD 對推估整月）
  const prevLivingForStability =
    baselineLiving[baselineLiving.length - 1]
    ?? aggregateMonth(rows, prevMonth, config, scope?.monthlyCache).cashFlowSplit.livingExpense;

  const accountRows = getAccountScopedRows(records, scope);
  let housingBurden = sumHousingBurdenInMonth(accountRows, targetMonth, config, openWindow);
  if (progress.state === 'open' && housingBurden <= 0) {
    // fallback：上月已結束 → 用完整關閉月
    const priorHousing = sumHousingBurdenInMonth(accountRows, shiftMonth(targetMonth, -1), config);
    if (priorHousing > 0) housingBurden = priorHousing;
  }

  const budgetRecords = budgets.length
    ? budgetRecordsForHealthScore(records, scope, openWindow)
    : [];

  const breakdown: HealthScoreBreakdown = {
    // 生活結餘：MTD 實際生活收支，不混推估整月支出
    livingSurplus: scoreLivingSurplus(livingIncomeMtd, livingNetMtd),
    stability: scoreStability(livingForScore, prevLivingForStability),
    spendControl: budgets.length
      ? scoreBudgetDiscipline(
        calculateBudgetStatus(budgetRecords, budgets, targetMonth, config).dailyStatuses,
      )
      : scoreSpendControl(livingForScore, baselineLiving),
    housingBurden: scoreHousingBurden(housingBurden, livingIncomeMtd),
    investmentHabit: scoreInvestmentHabit(
      investmentContribution(rows, targetMonth, openWindow),
      livingIncomeMtd,
    ),
  };

  const hasAny = kpiCurr.income > 0 || kpiCurr.expense > 0;
  const score = hasAny
    ? breakdown.livingSurplus +
      breakdown.stability +
      breakdown.spendControl +
      breakdown.housingBurden +
      breakdown.investmentHabit
    : null;

  return {
    score,
    insufficientData: !hasAny,
    breakdown,
    kpi: {
      income: kpiCurr.income,
      expense: kpiCurr.expense,
      net,
      savingsRate: rate,
      netVsPrevMonth: net - (kpiPrev.income - kpiPrev.expense),
      topExpenseCategory: top.name,
      topExpenseAmount: top.amount,
    },
    monthKey: toMonthKey(targetMonth),
  };
}

// ─── Phase 3: Savings + category trends ───

export function computeSavingsAnalysis(
  records: RawRecord[],
  endMonth: Date,
  months = 12,
  scope?: HealthScopeOptions
): SavingsAnalysis {
  const rows = getIncomeExpenseRows(records, scope);
  const list: SavingsMonth[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const t = shiftMonth(endMonth, -i);
    // 序列中的當月若未結束／未來：用 resolve（開月 MTD；未來月空）
    const m = resolveHealthMonthView(rows, t, DEFAULT_CONFIG, scope)?.aggregate
      ?? emptyMonthlyAggregate();
    list.push({
      monthKey: toMonthKey(t),
      income: m.income,
      expense: m.expense,
      net: m.income - m.expense,
      savingsRate: savingsRate(m.income, m.expense),
    });
  }

  const withRate = list.filter((m) => m.savingsRate !== null);
  // 用「12 個月合計」而不是每月比率取平均：低收入的月份不會被放大成 -900%。
  const totals = list.reduce(
    (sum, m) => ({ income: sum.income + m.income, expense: sum.expense + m.expense }),
    { income: 0, expense: 0 },
  );
  const averageRate = totals.income > 0
    ? savingsRate(totals.income, totals.expense)
    : null;

  let best: SavingsMonth | null = null;
  let worst: SavingsMonth | null = null;
  for (const m of withRate) {
    if (!best || (m.savingsRate as number) > (best.savingsRate as number)) best = m;
    if (!worst || (m.savingsRate as number) < (worst.savingsRate as number)) worst = m;
  }

  return { months: list, averageRate, best, worst };
}

export function computeCategoryTrend(
  records: RawRecord[],
  category: string,
  endMonth: Date,
  months = 12,
  scope?: HealthScopeOptions
): CategoryTrendPoint[] {
  const rows = getIncomeExpenseRows(records, scope);
  const out: CategoryTrendPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const t = shiftMonth(endMonth, -i);
    const m = resolveHealthMonthView(rows, t, DEFAULT_CONFIG, scope)?.aggregate
      ?? emptyMonthlyAggregate();
    out.push({
      monthKey: toMonthKey(t),
      amount: roundMoney(m.categoryTotals[category] || 0),
    });
  }
  return out;
}

export function computeTopCategoryByMonth(
  records: RawRecord[],
  endMonth: Date,
  months = 12,
  scope?: HealthScopeOptions
): { monthKey: string; category: string | null; amount: number }[] {
  const rows = getIncomeExpenseRows(records, scope);
  const out: { monthKey: string; category: string | null; amount: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const t = shiftMonth(endMonth, -i);
    const m = resolveHealthMonthView(rows, t, DEFAULT_CONFIG, scope)?.aggregate
      ?? emptyMonthlyAggregate();
    const top = topCategory(m.categoryTotals);
    out.push({ monthKey: toMonthKey(t), category: top.name, amount: top.amount });
  }
  return out;
}

export function listMainCategories(records: RawRecord[], endMonth: Date, months = 12, scope?: HealthScopeOptions): string[] {
  const rows = getIncomeExpenseRows(records, scope);
  const totals: Record<string, number> = {};
  for (let i = months - 1; i >= 0; i--) {
    const m = resolveHealthMonthView(rows, shiftMonth(endMonth, -i), DEFAULT_CONFIG, scope)?.aggregate
      ?? emptyMonthlyAggregate();
    for (const [k, v] of Object.entries(m.categoryTotals)) {
      totals[k] = (totals[k] || 0) + v;
    }
  }
  return Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .slice(0, 8);
}

