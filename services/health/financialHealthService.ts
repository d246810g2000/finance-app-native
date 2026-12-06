/**
 * 財務健檢：分數、儲蓄／趨勢、規則、行為、月報（無 LLM）。
 * 型別／口徑／聚合／Sankey 見同名前綴模組；本檔 re-export 以相容既有 import。
 */
import { RawRecord, BudgetRule, BudgetGlobalConfig, TransformedRecord } from '../../types';
import { calculateBudgetStatus, getProjectGroup, includedCategorySpend } from '../budget/budgetService';
import { formatYmdDate, shiftMonth } from '../../utils/dateUtils';
import {
  classifyCashFlowBucket,
  isInvestmentFeeExpense,
} from './cashFlowClassification';
import {
  detectRecurringChargesFromRows,
  getUpcomingPayments,
  type RecurringCharge,
} from './recurringCharges';
import {
  applyHealthScope,
  getIncomeExpenseRows,
  inferHealthScopeLabel,
} from './financialHealthScope';
import {
  aggregateMonth,
  buildMonthlyAggregateCache,
  HEALTH_DEFAULT_CONFIG,
  isFixedExpense,
} from './financialHealthAggregate';
import {
  expenseAbs,
  inMonth,
  isExpense,
  isIncome,
  monthEnd,
  monthStart,
  pctChange,
  recordDate,
  roundMoney,
  toMonthKey,
} from './financialHealthHelpers';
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
  BehaviorStats,
  CashFlowSplitMonth,
  CashflowMonth,
  CashflowSankey,
  CategoryShare,
  CategoryTrendPoint,
  HealthInsight,
  HealthOwnership,
  HealthScopeOptions,
  HealthScoreBreakdown,
  HealthScoreResult,
  MonthlyAggregate,
  MonthlyKpi,
  MonthlyReport,
  SavingsAnalysis,
  SavingsMonth,
} from './financialHealthTypes';
import { HEALTH_SCORE_WEIGHTS } from './financialHealthTypes';

export type {
  Achievement,
  BehaviorStats,
  CashFlowSplitMonth,
  CashflowMonth,
  CashflowSankey,
  CashflowSankeyColorKey,
  CashflowSankeyLink,
  CashflowSankeyNode,
  CashflowSankeySlice,
  CategoryShare,
  CategoryTrendPoint,
  HealthInsight,
  HealthOwnership,
  HealthScopeOptions,
  HealthScoreBreakdown,
  HealthScoreResult,
  MonthlyAggregate,
  MonthlyKpi,
  MonthlyReport,
  SavingsAnalysis,
  SavingsMonth,
} from './financialHealthTypes';
export { HEALTH_SCORE_WEIGHTS } from './financialHealthTypes';
export type { RecurringCharge, UpcomingPayment } from './recurringCharges';
export {
  applyHealthScope,
  getIncomeExpenseRows,
  inferHealthScopeLabel,
} from './financialHealthScope';
export {
  toMonthKey,
  monthStart,
  monthEnd,
  shiftMonth,
} from './financialHealthHelpers';
export {
  aggregateMonth,
  buildMonthlyAggregateCache,
} from './financialHealthAggregate';
export {
  computeCashFlowSplitMonth,
  computeCashflowMonth,
  computeCashflowSankey,
  computeCashflowSankeyLanes,
  computeCashflowYear,
  computeExpenseStructure,
} from './financialHealthSankey';

const DEFAULT_CONFIG = HEALTH_DEFAULT_CONFIG;

function savingsRate(income: number, expense: number): number | null {
  if (income <= 0) return null;
  return ((income - expense) / income) * 100;
}

function topCategory(categoryTotals: Record<string, number>): { name: string | null; amount: number } {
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

type MonthProgress = { elapsed: number; total: number; open: boolean };

function monthProgress(targetMonth: Date, asOf: Date): MonthProgress {
  const total = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
  const now = asOf.getTime();
  if (now < monthStart(targetMonth).getTime()) return { elapsed: 0, total, open: true };
  if (now > monthEnd(targetMonth).getTime()) return { elapsed: total, total, open: false };
  const elapsed = Math.min(total, Math.max(1, asOf.getDate()));
  return { elapsed, total, open: elapsed < total };
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** 進行中的月份：固定支出照實算，其餘生活支出依已過天數推成整月。 */
function referenceLivingExpense(
  rows: TransformedRecord[],
  target: Date,
  config: BudgetGlobalConfig,
  progress: MonthProgress,
): number {
  let fixed = 0;
  let variable = 0;
  for (const row of rows) {
    const date = recordDate(row);
    if (isNaN(date.getTime()) || !inMonth(date, target) || !isExpense(row)) continue;
    if (classifyCashFlowBucket(row['記錄類型'], row['主類別'] || '', row['子類別'] || '') !== 'living') continue;
    const amount = expenseAbs(row);
    if (isFixedExpense(row, config)) fixed += amount;
    else variable += amount;
  }
  const scale = progress.open && progress.elapsed > 0 ? progress.total / progress.elapsed : 1;
  return roundMoney(fixed + variable * scale);
}

/** 投資收入＋實質投入。手續費、轉帳費不算。 */
function investmentContribution(rows: TransformedRecord[], target: Date): number {
  let total = 0;
  for (const row of rows) {
    const date = recordDate(row);
    if (isNaN(date.getTime()) || !inMonth(date, target)) continue;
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
function getAccountScopedRows(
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

function sumHousingBurdenInMonth(
  rows: TransformedRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig,
): number {
  let total = 0;
  for (const r of rows) {
    if (!isExpense(r)) continue;
    const d = recordDate(r);
    if (isNaN(d.getTime()) || !inMonth(d, targetMonth)) continue;
    if (!isHousingBurdenExpense(r, config)) continue;
    total += expenseAbs(r);
  }
  return roundMoney(total);
}

export function computeHealthScore(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  budgets: BudgetRule[] = [],
  scope?: HealthScopeOptions
): HealthScoreResult {
  const rows = getIncomeExpenseRows(records, scope);
  const curr = aggregateMonth(rows, targetMonth, config, scope?.monthlyCache);
  const prev = aggregateMonth(rows, shiftMonth(targetMonth, -1), config, scope?.monthlyCache);
  const top = topCategory(curr.categoryTotals);
  const rate = savingsRate(curr.income, curr.expense);
  const net = curr.income - curr.expense;
  const split = curr.cashFlowSplit;
  const progress = monthProgress(targetMonth, scope?.asOf ?? new Date());
  const livingForScore = referenceLivingExpense(rows, targetMonth, config, progress);
  const baselineLiving: number[] = [];
  for (let i = SCORE_BASELINE_MONTHS; i >= 1; i--) {
    baselineLiving.push(
      aggregateMonth(rows, shiftMonth(targetMonth, -i), config, scope?.monthlyCache).cashFlowSplit.livingExpense,
    );
  }

  const accountRows = getAccountScopedRows(records, scope);
  let housingBurden = sumHousingBurdenInMonth(accountRows, targetMonth, config);
  if (progress.open && housingBurden <= 0) {
    const priorHousing = sumHousingBurdenInMonth(accountRows, shiftMonth(targetMonth, -1), config);
    if (priorHousing > 0) housingBurden = priorHousing;
  }

  const breakdown: HealthScoreBreakdown = {
    livingSurplus: scoreLivingSurplus(split.livingIncome, split.livingIncome - livingForScore),
    stability: scoreStability(livingForScore, baselineLiving[baselineLiving.length - 1] ?? 0),
    spendControl: budgets.length
      ? scoreBudgetDiscipline(calculateBudgetStatus(records, budgets, targetMonth, config).dailyStatuses)
      : scoreSpendControl(livingForScore, baselineLiving),
    housingBurden: scoreHousingBurden(housingBurden, split.livingIncome),
    investmentHabit: scoreInvestmentHabit(investmentContribution(rows, targetMonth), split.livingIncome),
  };

  const hasAny = curr.income > 0 || curr.expense > 0;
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
      income: curr.income,
      expense: curr.expense,
      net,
      savingsRate: rate,
      netVsPrevMonth: net - (prev.income - prev.expense),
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
    const m = aggregateMonth(rows, t, DEFAULT_CONFIG, scope?.monthlyCache);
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
    const m = aggregateMonth(rows, t, DEFAULT_CONFIG, scope?.monthlyCache);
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
    const m = aggregateMonth(rows, t, DEFAULT_CONFIG, scope?.monthlyCache);
    const top = topCategory(m.categoryTotals);
    out.push({ monthKey: toMonthKey(t), category: top.name, amount: top.amount });
  }
  return out;
}

export function listMainCategories(records: RawRecord[], endMonth: Date, months = 12, scope?: HealthScopeOptions): string[] {
  const rows = getIncomeExpenseRows(records, scope);
  const totals: Record<string, number> = {};
  for (let i = months - 1; i >= 0; i--) {
    const m = aggregateMonth(rows, shiftMonth(endMonth, -i), DEFAULT_CONFIG, scope?.monthlyCache);
    for (const [k, v] of Object.entries(m.categoryTotals)) {
      totals[k] = (totals[k] || 0) + v;
    }
  }
  return Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => k)
    .slice(0, 8);
}

// ─── Phase 4: Rules ───

export function evaluateHealthRules(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  budgets: BudgetRule[] = [],
  scope?: HealthScopeOptions
): HealthInsight[] {
  const rows = getIncomeExpenseRows(records, scope);
  const insights: HealthInsight[] = [];
  const curr = aggregateMonth(rows, targetMonth, config, scope?.monthlyCache);
  const prev = aggregateMonth(rows, shiftMonth(targetMonth, -1), config, scope?.monthlyCache);
  const prev2 = aggregateMonth(rows, shiftMonth(targetMonth, -2), config, scope?.monthlyCache);
  const rate = savingsRate(curr.income, curr.expense);
  const net = curr.income - curr.expense;
  const prevNet = prev.income - prev.expense;
  const split = curr.cashFlowSplit;
  const scopeTag = inferHealthScopeLabel(scope);
  const titled = (title: string) => `${scopeTag}｜${title}`;

  // 跨月增加與超支都跟預算頁同一批「納入專案」支出，不跟個人／共享切片走
  const spendNow = includedCategorySpend(records, targetMonth, config);
  const spendPrev = includedCategorySpend(records, shiftMonth(targetMonth, -1), config);
  const spendPrev2 = includedCategorySpend(records, shiftMonth(targetMonth, -2), config);
  const cats = new Set([
    ...Object.keys(spendNow),
    ...Object.keys(spendPrev),
    ...Object.keys(spendPrev2),
  ]);
  for (const cat of cats) {
    const a = spendPrev2[cat] || 0;
    const b = spendPrev[cat] || 0;
    const c = spendNow[cat] || 0;
    if (a > 0 && b > a && c > b) {
      insights.push({
        id: `cat-rise-${cat}`,
        severity: 'warning',
        title: titled(`${cat}連續三個月增加`),
        detail: `${toMonthKey(shiftMonth(targetMonth, -2))} $${a.toLocaleString()} → ${toMonthKey(shiftMonth(targetMonth, -1))} $${b.toLocaleString()} → 本月 $${c.toLocaleString()}`,
      });
    }
  }

  if (budgets.length) {
    const budget = calculateBudgetStatus(records, budgets, targetMonth, config);
    for (const status of budget.dailyStatuses) {
      const category = status.rule.category;
      const spent = status.spent;
      const limit = status.rule.monthlyLimit;
      if (status.status === 'exceeded') {
        insights.push({
          id: `over-budget-${category}`,
          severity: 'danger',
          title: `預算｜${category}超過預算`,
          detail: `日常已花 $${spent.toLocaleString()}／可支配 $${limit.toLocaleString()}`,
        });
      } else if (status.status === 'danger') {
        insights.push({
          id: `over-budget-${category}`,
          severity: 'warning',
          title: `預算｜${category}接近超支`,
          detail: `日常已花 $${spent.toLocaleString()}／可支配 $${limit.toLocaleString()}`,
        });
      }
    }
  }

  // Rule: living surplus low（不含投資收入灌水）
  if (split.livingIncome > 0) {
    const livingRate = (split.livingNet / split.livingIncome) * 100;
    if (livingRate < 10) {
      insights.push({
        id: 'low-living-surplus',
        severity: livingRate < 0 ? 'danger' : 'warning',
        title: titled('生活結餘偏低'),
        detail: `生活結餘率 ${livingRate.toFixed(1)}%（生活收入 $${roundMoney(split.livingIncome).toLocaleString()}）`,
      });
    }
  }

  // Rule: spend spike vs prior 2 months（無預算時的暴衝警示）
  if (!budgets.length) {
    const prevAvg =
      (prev.cashFlowSplit.livingExpense + prev2.cashFlowSplit.livingExpense) / 2;
    if (prevAvg > 0 && split.livingExpense > prevAvg * 1.3) {
      const growth = ((split.livingExpense / prevAvg) - 1) * 100;
      insights.push({
        id: 'living-spend-spike',
        severity: split.livingExpense > prevAvg * 1.5 ? 'danger' : 'warning',
        title: titled('生活支出明顯暴衝'),
        detail: `較近兩月均高出 ${growth.toFixed(0)}%（$${roundMoney(prevAvg).toLocaleString()} → $${roundMoney(split.livingExpense).toLocaleString()}）`,
      });
    }
  }

  // Rule: investment contribution thin（投資收入＋扣除手續費的投入，不是手續費本身）
  if (split.livingIncome > 0) {
    const contribution = investmentContribution(rows, targetMonth);
    const investRate = contribution / split.livingIncome;
    const prevLiving = prev.cashFlowSplit.livingIncome;
    const prevContribution = investmentContribution(rows, shiftMonth(targetMonth, -1));
    const prevInvest = prevLiving > 0 ? prevContribution / prevLiving : 0;
    if (investRate < 0.02 && prevInvest < 0.02) {
      insights.push({
        id: 'low-investment-habit',
        severity: 'info',
        title: titled('投資投入偏少'),
        detail: `本月投資收入與實質投入佔生活收入 ${(investRate * 100).toFixed(1)}%（手續費不計）`,
      });
    }
  }

  // Rule: housing burden high（含房屋購置，即使日常模式排除）
  const accountRows = getAccountScopedRows(records, scope);
  const housingBurden = sumHousingBurdenInMonth(accountRows, targetMonth, config);
  if (split.livingIncome > 0 && housingBurden / split.livingIncome >= 0.35) {
    const burdenPct = (housingBurden / split.livingIncome) * 100;
    insights.push({
      id: 'high-housing-burden',
      severity: burdenPct >= 50 ? 'danger' : 'warning',
      title: titled('住房與固定負擔偏高'),
      detail: `約佔生活收入 ${burdenPct.toFixed(0)}%（$${housingBurden.toLocaleString()}）`,
    });
  }

  // Rule: savings < 10%（總口徑，輔助）
  if (rate !== null && rate < 10) {
    insights.push({
      id: 'low-savings',
      severity: rate < 0 ? 'danger' : 'warning',
      title: titled('整體儲蓄率偏低'),
      detail: `本月儲蓄率 ${rate.toFixed(1)}%（門檻 10%）`,
    });
  }

  // Rule: expense > income
  if (curr.income > 0 && curr.expense > curr.income) {
    insights.push({
      id: 'expense-gt-income',
      severity: 'danger',
      title: titled('本月支出大於收入'),
      detail: `收入 $${curr.income.toLocaleString()}、支出 $${curr.expense.toLocaleString()}`,
    });
  } else if (curr.income === 0 && curr.expense > 0) {
    insights.push({
      id: 'expense-no-income',
      severity: 'warning',
      title: titled('本月有支出但無收入'),
      detail: `支出 $${curr.expense.toLocaleString()}`,
    });
  }

  // Rule: 2 months negative cashflow
  if (net < 0 && prevNet < 0) {
    insights.push({
      id: 'neg-cashflow-2m',
      severity: 'danger',
      title: titled('連續兩個月負現金流'),
      detail: `上月結餘 $${prevNet.toLocaleString()}、本月 $${net.toLocaleString()}`,
    });
  }

  // Rule: same merchant >= 10 times in last 7 days of month window
  const weekEnd = monthEnd(targetMonth);
  const weekStart = new Date(weekEnd);
  weekStart.setDate(weekStart.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);
  const merchantCounts: Record<string, number> = {};
  for (const r of rows) {
    if (!isExpense(r)) continue;
    const d = recordDate(r);
    if (isNaN(d.getTime()) || d < weekStart || d > weekEnd) continue;
    const m = (r['商家'] || '').trim() || '未知';
    if (m === '未知' || m.length < 2) continue;
    merchantCounts[m] = (merchantCounts[m] || 0) + 1;
  }
  for (const [m, n] of Object.entries(merchantCounts)) {
    if (n >= 10) {
      insights.push({
        id: `merchant-freq-${m}`,
        severity: 'info',
        title: titled(`${m}一週消費過密`),
        detail: `近 7 天出現 ${n} 次`,
      });
    }
  }

  // Rule: fixed expense +20%
  if (prev.fixedExpense > 0 && curr.fixedExpense >= prev.fixedExpense * 1.2) {
    const growth = pctChange(curr.fixedExpense, prev.fixedExpense);
    insights.push({
      id: 'fixed-up-20',
      severity: 'warning',
      title: titled('固定支出明顯增加'),
      detail: `較上月增加 ${growth !== null ? growth.toFixed(0) : '?'}%（$${prev.fixedExpense.toLocaleString()} → $${curr.fixedExpense.toLocaleString()}）`,
    });
  }

  const severityRank = { danger: 0, warning: 1, info: 2 };
  return insights.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
}

// ─── Phase 5: Recurring / upcoming ───

export function detectRecurringCharges(records: RawRecord[], scope?: HealthScopeOptions): RecurringCharge[] {
  const rows = getIncomeExpenseRows(records, scope).filter(isExpense);
  return detectRecurringChargesFromRows(records, rows);
}

export { getUpcomingPayments };

// ─── Phase 6: Behavior ───

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

function parseHour(timeStr: string): number | null {
  if (!timeStr) return null;
  const cleaned = timeStr.replace(':', '');
  if (cleaned.length >= 2 && /^\d+$/.test(cleaned.slice(0, 2))) {
    const h = parseInt(cleaned.slice(0, 2), 10);
    if (h >= 0 && h <= 23) return h;
  }
  return null;
}

export function computeBehaviorStats(
  records: RawRecord[],
  targetMonth: Date,
  scope?: HealthScopeOptions
): BehaviorStats {
  const rows = getIncomeExpenseRows(records, scope).filter(isExpense);
  const byWeekday = WEEKDAY_LABELS.map((label) => ({ label: `星期${label}`, amount: 0 }));
  const byMonthThird = [
    { label: '1–10 日', amount: 0 },
    { label: '11–20 日', amount: 0 },
    { label: '21–31 日', amount: 0 },
  ];
  const hourBuckets = [
    { label: '凌晨', amount: 0 }, // 0-5
    { label: '上午', amount: 0 }, // 6-11
    { label: '下午', amount: 0 }, // 12-17
    { label: '晚上', amount: 0 }, // 18-23
  ];
  let timedCount = 0;
  let largestTxn: BehaviorStats['largestTxn'] = null;
  const byDay: Record<string, number> = {};
  let txnCount = 0;
  let expenseSum = 0;

  for (const r of rows) {
    const d = recordDate(r);
    if (isNaN(d.getTime()) || !inMonth(d, targetMonth)) continue;
    const amt = expenseAbs(r);
    txnCount += 1;
    expenseSum += amt;

    byWeekday[d.getDay()].amount += amt;
    const day = d.getDate();
    if (day <= 10) byMonthThird[0].amount += amt;
    else if (day <= 20) byMonthThird[1].amount += amt;
    else byMonthThird[2].amount += amt;

    const hour = parseHour(r['時間'] || '');
    if (hour !== null) {
      timedCount += 1;
      if (hour < 6) hourBuckets[0].amount += amt;
      else if (hour < 12) hourBuckets[1].amount += amt;
      else if (hour < 18) hourBuckets[2].amount += amt;
      else hourBuckets[3].amount += amt;
    }

    const merchant = (r['商家'] || r['名稱'] || '未命名').trim() || '未命名';
    if (!largestTxn || amt > largestTxn.amount) {
      largestTxn = { amount: roundMoney(amt), merchant, date: formatYmdDate(d) };
    }

    const key = formatYmdDate(d);
    byDay[key] = (byDay[key] || 0) + amt;
  }

  let maxSpendDay: BehaviorStats['maxSpendDay'] = null;
  for (const [date, amount] of Object.entries(byDay)) {
    if (!maxSpendDay || amount > maxSpendDay.amount) {
      maxSpendDay = { date, amount: roundMoney(amount) };
    }
  }

  // Reliable time if at least 30% of txns have non-default variety (not all same hour)
  const nonZeroBuckets = hourBuckets.filter((b) => b.amount > 0).length;
  const hasReliableTime = timedCount >= 5 && nonZeroBuckets >= 2;

  const daysInMonth = monthEnd(targetMonth).getDate();
  // for current month use days elapsed
  const now = new Date();
  const daysElapsed =
    now.getFullYear() === targetMonth.getFullYear() && now.getMonth() === targetMonth.getMonth()
      ? Math.max(1, now.getDate())
      : daysInMonth;

  return {
    byWeekday: byWeekday.map((x) => ({ ...x, amount: roundMoney(x.amount) })),
    byMonthThird: byMonthThird.map((x) => ({ ...x, amount: roundMoney(x.amount) })),
    byHourBucket: hasReliableTime
      ? hourBuckets.map((x) => ({ ...x, amount: roundMoney(x.amount) }))
      : null,
    hasReliableTime,
    largestTxn,
    maxSpendDay,
    avgDaily: roundMoney(expenseSum / daysElapsed),
    avgTxn: txnCount ? roundMoney(expenseSum / txnCount) : 0,
    txnCount,
  };
}

// ─── Phase 7: Report + achievements ───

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
  const rows = getIncomeExpenseRows(records, scope);
  const curr = aggregateMonth(rows, targetMonth, config, scope?.monthlyCache);
  const prev = aggregateMonth(rows, shiftMonth(targetMonth, -1), config, scope?.monthlyCache);
  const prev2 = aggregateMonth(rows, shiftMonth(targetMonth, -2), config, scope?.monthlyCache);
  const rate = savingsRate(curr.income, curr.expense);
  const net = curr.income - curr.expense;
  const prevNet = prev.income - prev.expense;
  const prev2Net = prev2.income - prev2.expense;

  const overBudget = budgets.length > 0 && calculateBudgetStatus(records, budgets, targetMonth, config)
    .dailyStatuses.some((status) => status.status === 'exceeded');

  const yearSavings = computeSavingsAnalysis(records, targetMonth, 12, scope);
  const isBestSavings =
    yearSavings.best !== null &&
    yearSavings.best.monthKey === toMonthKey(targetMonth) &&
    yearSavings.best.savingsRate !== null;

  return [
    {
      id: 'pos-cashflow-3m',
      title: '連續 3 個月正現金流',
      detail: '收入持續大於支出',
      unlocked: net > 0 && prevNet > 0 && prev2Net > 0,
    },
    {
      id: 'savings-30',
      title: '儲蓄率達 30%',
      detail: rate !== null ? `本月 ${rate.toFixed(1)}%` : '本月無足夠收入資料',
      unlocked: rate !== null && rate >= 30,
    },
    {
      id: 'no-overspend',
      title: '本月沒有超支',
      detail: budgets.length ? '所有預算類別皆未超限' : '尚未設定預算（視為未解鎖條件）',
      unlocked: budgets.length > 0 && !overBudget && curr.expense > 0,
    },
    {
      id: 'best-savings-year',
      title: '近一年最佳儲蓄月',
      detail: yearSavings.best
        ? `最佳：${yearSavings.best.monthKey}（${yearSavings.best.savingsRate?.toFixed(1)}%）`
        : '資料不足',
      unlocked: !!isBestSavings,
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
