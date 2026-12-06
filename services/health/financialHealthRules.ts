/**
 * 健檢規則洞察。
 * 開月比較走 aggregateDateWindow（同經過天數）；禁止 MTD 讀整月 monthlyCache。
 */
import { RawRecord, BudgetRule, BudgetGlobalConfig } from '../../types';
import { calculateBudgetStatus } from '../budget/budgetService';
import {
  filterRawRecordsByHealthOwnership,
  getIncomeExpenseRows,
  inferHealthScopeLabel,
} from './financialHealthScope';
import {
  aggregateDateWindow,
  aggregateMonth,
  HEALTH_DEFAULT_CONFIG,
} from './financialHealthAggregate';
import {
  isExpense,
  monthEnd,
  monthStart,
  pctChange,
  recordDate,
  roundMoney,
  toMonthKey,
} from './financialHealthHelpers';
import { shiftMonth } from '../../utils/dateUtils';
import type { HealthInsight, HealthScopeOptions, MonthlyAggregate } from './financialHealthTypes';
import {
  getAccountScopedRows,
  investmentContribution,
  savingsRate,
  sumHousingBurdenInMonth,
} from './financialHealthScore';
import {
  alignedElapsedWindow,
  comparisonElapsedDays,
  endOfDay,
  monthAnalysisWindow,
  type MonthProgress,
} from './monthProgress';

const DEFAULT_CONFIG = HEALTH_DEFAULT_CONFIG;

function aggregateForCompare(
  rows: ReturnType<typeof getIncomeExpenseRows>,
  month: Date,
  targetMonth: Date,
  progress: MonthProgress,
  analysisStart: Date,
  analysisEnd: Date,
  config: BudgetGlobalConfig,
  cache?: Map<string, MonthlyAggregate>,
): MonthlyAggregate {
  const sameMonth =
    month.getFullYear() === targetMonth.getFullYear() &&
    month.getMonth() === targetMonth.getMonth();

  if (progress.state === 'closed') {
    return aggregateMonth(rows, month, config, cache);
  }

  // open：一律日期窗，不碰 monthlyCache
  if (sameMonth) {
    return aggregateDateWindow(rows, analysisStart, analysisEnd, config);
  }
  const days = comparisonElapsedDays(progress, month);
  const window = alignedElapsedWindow(month, days);
  return aggregateDateWindow(rows, window.start, window.end, config);
}

function comparisonLabel(progress: MonthProgress, asOf: Date): string {
  if (progress.state === 'open') {
    return `截至 ${asOf.getMonth() + 1}/${asOf.getDate()}（同經過天數）`;
  }
  return '完整月份';
}

function merchantFreqWindow(
  targetMonth: Date,
  progress: MonthProgress,
  asOf: Date,
): { start: Date; end: Date } {
  const windowEnd = progress.state === 'open' ? endOfDay(asOf) : monthEnd(targetMonth);
  const startCandidate = new Date(windowEnd);
  startCandidate.setDate(startCandidate.getDate() - 6);
  startCandidate.setHours(0, 0, 0, 0);
  const monthBegin = monthStart(targetMonth);
  const windowStart = startCandidate.getTime() < monthBegin.getTime() ? monthBegin : startCandidate;
  return { start: windowStart, end: windowEnd };
}

export function evaluateHealthRules(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig = DEFAULT_CONFIG,
  budgets: BudgetRule[] = [],
  scope?: HealthScopeOptions,
): HealthInsight[] {
  const asOf = scope?.asOf ?? new Date();
  const analysis = monthAnalysisWindow(targetMonth, asOf);
  if (!analysis) {
    // 未來月份：不產生比較／期間洞察
    return [];
  }

  const { start: analysisStart, end: analysisEnd, progress } = analysis;
  const rows = getIncomeExpenseRows(records, scope);
  const insights: HealthInsight[] = [];
  const cache = progress.state === 'closed' ? scope?.monthlyCache : undefined;

  const curr = aggregateForCompare(
    rows, targetMonth, targetMonth, progress, analysisStart, analysisEnd, config, cache,
  );
  const prevMonth = shiftMonth(targetMonth, -1);
  const prev2Month = shiftMonth(targetMonth, -2);
  const prev = aggregateForCompare(
    rows, prevMonth, targetMonth, progress, analysisStart, analysisEnd, config, cache,
  );
  const prev2 = aggregateForCompare(
    rows, prev2Month, targetMonth, progress, analysisStart, analysisEnd, config, cache,
  );

  const rate = savingsRate(curr.income, curr.expense);
  const net = curr.income - curr.expense;
  const prevNet = prev.income - prev.expense;
  const split = curr.cashFlowSplit;
  const scopeTag = inferHealthScopeLabel(scope);
  const titled = (title: string) => `${scopeTag}｜${title}`;
  const periodNote = comparisonLabel(progress, asOf);

  // 分類連續增加：scoped 分類合計＋同期間窗（不再用全戶 includedCategorySpend）
  const cats = new Set([
    ...Object.keys(curr.categoryTotals),
    ...Object.keys(prev.categoryTotals),
    ...Object.keys(prev2.categoryTotals),
  ]);
  for (const cat of cats) {
    const a = prev2.categoryTotals[cat] || 0;
    const b = prev.categoryTotals[cat] || 0;
    const c = curr.categoryTotals[cat] || 0;
    if (a > 0 && b > a && c > b) {
      insights.push({
        id: `cat-rise-${cat}`,
        severity: 'warning',
        title: titled(`${cat}連續三個月增加`),
        detail: `${toMonthKey(prev2Month)} $${a.toLocaleString()} → ${toMonthKey(prevMonth)} $${b.toLocaleString()} → 本月 $${c.toLocaleString()}（${periodNote}）`,
      });
    }
  }

  // 預算：同一限額 × Health ownership ∩ includedProjects；不傳全戶 RecordIndex
  if (budgets.length) {
    const budgetRecords = filterRawRecordsByHealthOwnership(records, scope);
    const budget = calculateBudgetStatus(budgetRecords, budgets, targetMonth, config);
    for (const status of budget.dailyStatuses) {
      const category = status.rule.category;
      const spent = status.spent;
      const limit = status.rule.monthlyLimit;
      if (status.status === 'exceeded') {
        insights.push({
          id: `over-budget-${category}`,
          severity: 'danger',
          title: `預算｜${category}超過預算`,
          detail: `日常已花 $${spent.toLocaleString()}／可支配 $${limit.toLocaleString()}（預算納入專案 ∩ ${scopeTag}）`,
        });
      } else if (status.status === 'danger') {
        insights.push({
          id: `over-budget-${category}`,
          severity: 'warning',
          title: `預算｜${category}接近超支`,
          detail: `日常已花 $${spent.toLocaleString()}／可支配 $${limit.toLocaleString()}（預算納入專案 ∩ ${scopeTag}）`,
        });
      }
    }
  }

  if (split.livingIncome > 0) {
    const livingRate = (split.livingNet / split.livingIncome) * 100;
    if (livingRate < 10) {
      insights.push({
        id: 'low-living-surplus',
        severity: livingRate < 0 ? 'danger' : 'warning',
        title: titled('生活結餘偏低'),
        detail: `生活結餘率 ${livingRate.toFixed(1)}%（生活收入 $${roundMoney(split.livingIncome).toLocaleString()}；${periodNote}）`,
      });
    }
  }

  // 與預算解耦：有預算時仍可產生生活支出暴衝
  {
    const prevAvg =
      (prev.cashFlowSplit.livingExpense + prev2.cashFlowSplit.livingExpense) / 2;
    if (prevAvg > 0 && split.livingExpense > prevAvg * 1.3) {
      const growth = ((split.livingExpense / prevAvg) - 1) * 100;
      insights.push({
        id: 'living-spend-spike',
        severity: split.livingExpense > prevAvg * 1.5 ? 'danger' : 'warning',
        title: titled('生活支出明顯暴衝'),
        detail: `較近兩月同期間均高出 ${growth.toFixed(0)}%（$${roundMoney(prevAvg).toLocaleString()} → $${roundMoney(split.livingExpense).toLocaleString()}；${periodNote}）`,
      });
    }
  }

  if (split.livingIncome > 0) {
    const contribution = investmentContribution(rows, targetMonth);
    const investRate = contribution / split.livingIncome;
    const prevLiving = prev.cashFlowSplit.livingIncome;
    const prevContribution = investmentContribution(rows, prevMonth);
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

  if (rate !== null && rate < 10) {
    insights.push({
      id: 'low-savings',
      severity: rate < 0 ? 'danger' : 'warning',
      title: titled('整體儲蓄率偏低'),
      detail: `本月儲蓄率 ${rate.toFixed(1)}%（門檻 10%；${periodNote}）`,
    });
  }

  if (curr.income > 0 && curr.expense > curr.income) {
    insights.push({
      id: 'expense-gt-income',
      severity: 'danger',
      title: titled('本月支出大於收入'),
      detail: `收入 $${curr.income.toLocaleString()}、支出 $${curr.expense.toLocaleString()}（${periodNote}）`,
    });
  } else if (curr.income === 0 && curr.expense > 0) {
    insights.push({
      id: 'expense-no-income',
      severity: 'warning',
      title: titled('本月有支出但無收入'),
      detail: `支出 $${curr.expense.toLocaleString()}（${periodNote}）`,
    });
  }

  if (net < 0 && prevNet < 0) {
    insights.push({
      id: 'neg-cashflow-2m',
      severity: 'danger',
      title: titled('連續兩個月負現金流'),
      detail: `上月結餘 $${prevNet.toLocaleString()}、本月 $${net.toLocaleString()}（${periodNote}）`,
    });
  }

  const freqWindow = merchantFreqWindow(targetMonth, progress, asOf);
  const merchantCounts: Record<string, number> = {};
  for (const r of rows) {
    if (!isExpense(r)) continue;
    const d = recordDate(r);
    if (isNaN(d.getTime()) || d < freqWindow.start || d > freqWindow.end) continue;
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
        detail: `近 7 天出現 ${n} 次（${freqWindow.start.getMonth() + 1}/${freqWindow.start.getDate()}–${freqWindow.end.getMonth() + 1}/${freqWindow.end.getDate()}）`,
      });
    }
  }

  if (prev.fixedExpense > 0 && curr.fixedExpense >= prev.fixedExpense * 1.2) {
    const growth = pctChange(curr.fixedExpense, prev.fixedExpense);
    insights.push({
      id: 'fixed-up-20',
      severity: 'warning',
      title: titled('固定支出明顯增加'),
      detail: `較上月同期間增加 ${growth !== null ? growth.toFixed(0) : '?'}%（$${prev.fixedExpense.toLocaleString()} → $${curr.fixedExpense.toLocaleString()}；${periodNote}）`,
    });
  }

  const severityRank = { danger: 0, warning: 1, info: 2 };
  return insights.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);
}
