/**
 * 健檢規則洞察。
 * 開月比較走 aggregateDateWindow（同經過天數）；禁止 MTD 讀整月 monthlyCache。
 */
import { RawRecord, BudgetRule, BudgetGlobalConfig } from '../../types';
import { calculateBudgetStatus } from '../budget/budgetService';
import {
  computeMerchantTrends,
  merchantTrendsToInsights,
} from '../merchant/merchantTrendService';
import { shiftMonth } from '../../utils/dateUtils';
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
  filterRawRecordsByDateWindow,
  isExpense,
  monthEnd,
  monthStart,
  recordDate,
  roundMoney,
  toMonthKey,
} from './financialHealthHelpers';
import type {
  HealthInsight,
  HealthScopeOptions,
  InsightComparisonMode,
  MonthlyAggregate,
} from './financialHealthTypes';
import {
  getAccountScopedRows,
  investmentContribution,
  savingsRate,
  sumHousingBurdenInMonth,
} from './financialHealthScore';
import { deltaFraction, expenseIdsInWindow, incomeIdsInWindow } from './insightHelpers';
import { rankInsights } from './insightRanking';
import {
  alignedElapsedWindow,
  comparisonElapsedDays,
  endOfDay,
  monthAnalysisWindow,
  type MonthProgress,
} from './monthProgress';
import { detectOutlierTransactions } from './outlierTxnService';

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
  if (sameMonth) {
    return aggregateDateWindow(rows, analysisStart, analysisEnd, config);
  }
  const days = comparisonElapsedDays(progress, month);
  const window = alignedElapsedWindow(month, days);
  return aggregateDateWindow(rows, window.start, window.end, config);
}

function windowForMonth(
  month: Date,
  targetMonth: Date,
  progress: MonthProgress,
  analysisStart: Date,
  analysisEnd: Date,
): { start: Date; end: Date } {
  const sameMonth =
    month.getFullYear() === targetMonth.getFullYear() &&
    month.getMonth() === targetMonth.getMonth();
  if (progress.state === 'closed') {
    return {
      start: monthStart(month),
      end: monthEnd(month),
    };
  }
  if (sameMonth) return { start: analysisStart, end: analysisEnd };
  return alignedElapsedWindow(month, comparisonElapsedDays(progress, month));
}

function comparisonMeta(progress: MonthProgress, asOf: Date): {
  label: string;
  mode: InsightComparisonMode;
} {
  if (progress.state === 'open') {
    return {
      label: `截至 ${asOf.getMonth() + 1}/${asOf.getDate()}（同經過天數）`,
      mode: 'same-elapsed',
    };
  }
  return { label: '完整月份', mode: 'full-month' };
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
  if (!analysis) return [];

  const { start: analysisStart, end: analysisEnd, progress } = analysis;
  const rows = getIncomeExpenseRows(records, scope);
  const insights: HealthInsight[] = [];
  const cache = progress.state === 'closed' ? scope?.monthlyCache : undefined;
  const { label: periodNote, mode: comparisonMode } = comparisonMeta(progress, asOf);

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

  const currWin = windowForMonth(targetMonth, targetMonth, progress, analysisStart, analysisEnd);
  const prevWin = windowForMonth(prevMonth, targetMonth, progress, analysisStart, analysisEnd);
  const prev2Win = windowForMonth(prev2Month, targetMonth, progress, analysisStart, analysisEnd);
  const yoyMonth = shiftMonth(targetMonth, -12);
  const yoyWin = windowForMonth(yoyMonth, targetMonth, progress, analysisStart, analysisEnd);
  const yoyAgg = aggregateForCompare(
    rows, yoyMonth, targetMonth, progress, analysisStart, analysisEnd, config, cache,
  );

  const rate = savingsRate(curr.income, curr.expense);
  const net = curr.income - curr.expense;
  const prevNet = prev.income - prev.expense;
  const split = curr.cashFlowSplit;
  const scopeTag = inferHealthScopeLabel(scope);
  const titled = (title: string) => `${scopeTag}｜${title}`;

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
        kind: 'category_trend',
        severity: 'warning',
        title: titled(`${cat}連續三個月增加`),
        detail: `${toMonthKey(prev2Month)} $${a.toLocaleString()} → ${toMonthKey(prevMonth)} $${b.toLocaleString()} → 本月 $${c.toLocaleString()}（${periodNote}）`,
        impactAmount: c - b,
        deltaPct: deltaFraction(c, b),
        comparisonMode,
        comparisonLabel: periodNote,
        subjectKey: cat,
        recordIds: [
          ...expenseIdsInWindow(rows, prev2Win.start, prev2Win.end, (r) => (r['主類別'] || '') === cat),
          ...expenseIdsInWindow(rows, prevWin.start, prevWin.end, (r) => (r['主類別'] || '') === cat),
          ...expenseIdsInWindow(rows, currWin.start, currWin.end, (r) => (r['主類別'] || '') === cat),
        ],
      });
    }
  }

  // YoY：本月 vs 去年同月同窗，取分類增幅 top
  const yoyDeltas = Object.keys(curr.categoryTotals)
    .map((cat) => {
      const now = curr.categoryTotals[cat] || 0;
      const then = yoyAgg.categoryTotals[cat] || 0;
      const delta = deltaFraction(now, then);
      return { cat, now, then, delta, abs: now - then };
    })
    .filter((x) => x.then > 0 && x.delta != null && x.delta >= 0.3 && x.abs >= 500)
    .sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0))
    .slice(0, 3);
  for (const item of yoyDeltas) {
    insights.push({
      id: `yoy-${item.cat}`,
      kind: 'yoy',
      severity: (item.delta ?? 0) >= 0.5 ? 'danger' : 'warning',
      title: titled(`${item.cat}較去年同期上升`),
      detail: `去年同期間 $${item.then.toLocaleString()} → $${item.now.toLocaleString()}（+${((item.delta ?? 0) * 100).toFixed(0)}%；${periodNote}）`,
      impactAmount: item.abs,
      deltaPct: item.delta,
      comparisonMode,
      comparisonLabel: periodNote,
      subjectKey: item.cat,
      recordIds: [
        ...expenseIdsInWindow(rows, yoyWin.start, yoyWin.end, (r) => (r['主類別'] || '') === item.cat),
        ...expenseIdsInWindow(rows, currWin.start, currWin.end, (r) => (r['主類別'] || '') === item.cat),
      ],
    });
  }

  if (budgets.length) {
    const budgetWindow = progress.state === 'open'
      ? { start: analysisStart, end: analysisEnd }
      : undefined;
    const budgetRecords = budgetWindow
      ? filterRawRecordsByDateWindow(
        filterRawRecordsByHealthOwnership(records, scope),
        budgetWindow,
      )
      : filterRawRecordsByHealthOwnership(records, scope);
    const budget = calculateBudgetStatus(budgetRecords, budgets, targetMonth, config);
    const budgetMode: InsightComparisonMode = progress.state === 'open' ? 'same-elapsed' : 'full-month';
    const budgetPeriodNote = progress.state === 'open'
      ? `截至 ${asOf.getMonth() + 1}/${asOf.getDate()}（MTD）∩ ${scopeTag}`
      : `完整月份 ∩ ${scopeTag}`;
    for (const status of budget.dailyStatuses) {
      const category = status.rule.category;
      const spent = status.spent;
      const limit = status.rule.monthlyLimit;
      if (status.status === 'exceeded' || status.status === 'danger') {
        insights.push({
          id: `over-budget-${category}`,
          kind: 'budget',
          severity: status.status === 'exceeded' ? 'danger' : 'warning',
          title: `預算｜${category}${status.status === 'exceeded' ? '超過預算' : '接近超支'}`,
          detail: `日常已花 $${spent.toLocaleString()}／可支配 $${limit.toLocaleString()}（預算納入專案 ∩ ${budgetPeriodNote}）`,
          impactAmount: Math.max(0, spent - limit),
          deltaPct: limit > 0 ? spent / limit - 1 : null,
          comparisonMode: budgetMode,
          comparisonLabel: `預算口徑 ∩ ${budgetPeriodNote}`,
          subjectKey: category,
          recordIds: expenseIdsInWindow(
            rows, currWin.start, currWin.end, (r) => (r['主類別'] || '') === category,
          ),
        });
      }
    }
  }

  if (split.livingIncome > 0) {
    const livingRate = (split.livingNet / split.livingIncome) * 100;
    if (livingRate < 10) {
      insights.push({
        id: 'low-living-surplus',
        kind: 'cashflow',
        severity: livingRate < 0 ? 'danger' : 'warning',
        title: titled('生活結餘偏低'),
        detail: `生活結餘率 ${livingRate.toFixed(1)}%（生活收入 $${roundMoney(split.livingIncome).toLocaleString()}；${periodNote}）`,
        impactAmount: Math.max(0, -split.livingNet),
        comparisonMode,
        comparisonLabel: periodNote,
        recordIds: [
          ...incomeIdsInWindow(rows, currWin.start, currWin.end),
          ...expenseIdsInWindow(rows, currWin.start, currWin.end),
        ],
      });
    }
  }

  {
    const prevAvg =
      (prev.cashFlowSplit.livingExpense + prev2.cashFlowSplit.livingExpense) / 2;
    if (prevAvg > 0 && split.livingExpense > prevAvg * 1.3) {
      const growth = deltaFraction(split.livingExpense, prevAvg);
      insights.push({
        id: 'living-spend-spike',
        kind: 'cashflow',
        severity: split.livingExpense > prevAvg * 1.5 ? 'danger' : 'warning',
        title: titled('生活支出明顯暴衝'),
        detail: `較近兩月同期間均高出 ${growth != null ? (growth * 100).toFixed(0) : '?'}%（$${roundMoney(prevAvg).toLocaleString()} → $${roundMoney(split.livingExpense).toLocaleString()}；${periodNote}）`,
        impactAmount: split.livingExpense - prevAvg,
        deltaPct: growth,
        comparisonMode,
        comparisonLabel: periodNote,
        recordIds: [
          ...expenseIdsInWindow(rows, prev2Win.start, prev2Win.end),
          ...expenseIdsInWindow(rows, prevWin.start, prevWin.end),
          ...expenseIdsInWindow(rows, currWin.start, currWin.end),
        ],
      });
    }
  }

  if (split.livingIncome > 0) {
    const contribution = investmentContribution(rows, targetMonth, currWin);
    const investRate = contribution / split.livingIncome;
    const prevLiving = prev.cashFlowSplit.livingIncome;
    const prevContribution = investmentContribution(rows, prevMonth, prevWin);
    const prevInvest = prevLiving > 0 ? prevContribution / prevLiving : 0;
    if (investRate < 0.02 && prevInvest < 0.02) {
      insights.push({
        id: 'low-investment-habit',
        kind: 'other',
        severity: 'info',
        title: titled('投資投入偏少'),
        detail: `本月投資收入與實質投入佔生活收入 ${(investRate * 100).toFixed(1)}%（手續費不計；${periodNote}）`,
        comparisonMode,
        comparisonLabel: periodNote,
      });
    }
  }

  const accountRows = getAccountScopedRows(records, scope);
  const housingBurden = sumHousingBurdenInMonth(accountRows, targetMonth, config, currWin);
  if (split.livingIncome > 0 && housingBurden / split.livingIncome >= 0.35) {
    const burdenPct = (housingBurden / split.livingIncome) * 100;
    insights.push({
      id: 'high-housing-burden',
      kind: 'housing',
      severity: burdenPct >= 50 ? 'danger' : 'warning',
      title: titled('住房與固定負擔偏高'),
      detail: `約佔生活收入 ${burdenPct.toFixed(0)}%（$${housingBurden.toLocaleString()}；${periodNote}）`,
      impactAmount: housingBurden,
      comparisonMode,
      comparisonLabel: periodNote,
    });
  }

  if (rate !== null && rate < 10) {
    insights.push({
      id: 'low-savings',
      kind: 'cashflow',
      severity: rate < 0 ? 'danger' : 'warning',
      title: titled('整體儲蓄率偏低'),
      detail: `本月儲蓄率 ${rate.toFixed(1)}%（門檻 10%；${periodNote}）`,
      comparisonMode,
      comparisonLabel: periodNote,
      recordIds: [
        ...incomeIdsInWindow(rows, currWin.start, currWin.end),
        ...expenseIdsInWindow(rows, currWin.start, currWin.end),
      ],
    });
  }

  if (curr.income > 0 && curr.expense > curr.income) {
    insights.push({
      id: 'expense-gt-income',
      kind: 'cashflow',
      severity: 'danger',
      title: titled('本月支出大於收入'),
      detail: `收入 $${curr.income.toLocaleString()}、支出 $${curr.expense.toLocaleString()}（${periodNote}）`,
      impactAmount: curr.expense - curr.income,
      comparisonMode,
      comparisonLabel: periodNote,
      recordIds: expenseIdsInWindow(rows, currWin.start, currWin.end),
    });
  } else if (curr.income === 0 && curr.expense > 0) {
    insights.push({
      id: 'expense-no-income',
      kind: 'cashflow',
      severity: 'warning',
      title: titled('本月有支出但無收入'),
      detail: `支出 $${curr.expense.toLocaleString()}（${periodNote}）`,
      impactAmount: curr.expense,
      comparisonMode,
      comparisonLabel: periodNote,
      recordIds: expenseIdsInWindow(rows, currWin.start, currWin.end),
    });
  }

  if (net < 0 && prevNet < 0) {
    insights.push({
      id: 'neg-cashflow-2m',
      kind: 'cashflow',
      severity: 'danger',
      title: titled('連續兩個月負現金流'),
      detail: `上月結餘 $${prevNet.toLocaleString()}、本月 $${net.toLocaleString()}（${periodNote}）`,
      impactAmount: Math.abs(net),
      comparisonMode,
      comparisonLabel: periodNote,
      recordIds: [
        ...expenseIdsInWindow(rows, prevWin.start, prevWin.end),
        ...expenseIdsInWindow(rows, currWin.start, currWin.end),
      ],
    });
  }

  const freqWindow = merchantFreqWindow(targetMonth, progress, asOf);
  const merchantCounts: Record<string, number> = {};
  const merchantIds: Record<string, string[]> = {};
  for (const r of rows) {
    if (!isExpense(r)) continue;
    const d = recordDate(r);
    if (isNaN(d.getTime()) || d < freqWindow.start || d > freqWindow.end) continue;
    const m = (r['商家'] || '').trim() || '未知';
    if (m === '未知' || m.length < 2) continue;
    merchantCounts[m] = (merchantCounts[m] || 0) + 1;
    const id = String(r.id || '').trim();
    if (id) {
      if (!merchantIds[m]) merchantIds[m] = [];
      merchantIds[m].push(id);
    }
  }
  for (const [m, n] of Object.entries(merchantCounts)) {
    if (n >= 10) {
      insights.push({
        id: `merchant-freq-${m}`,
        kind: 'merchant_freq',
        severity: 'info',
        title: titled(`${m}一週消費過密`),
        detail: `近 7 天出現 ${n} 次（${freqWindow.start.getMonth() + 1}/${freqWindow.start.getDate()}–${freqWindow.end.getMonth() + 1}/${freqWindow.end.getDate()}）`,
        impactAmount: n,
        comparisonMode: 'trailing-window',
        comparisonLabel: '近 7 天',
        subjectKey: m,
        recordIds: merchantIds[m] ?? [],
      });
    }
  }

  if (prev.fixedExpense > 0 && curr.fixedExpense >= prev.fixedExpense * 1.2) {
    const growth = deltaFraction(curr.fixedExpense, prev.fixedExpense);
    insights.push({
      id: 'fixed-up-20',
      kind: 'cashflow',
      severity: 'warning',
      title: titled('固定支出明顯增加'),
      detail: `較上月同期間增加 ${growth != null ? (growth * 100).toFixed(0) : '?'}%（$${prev.fixedExpense.toLocaleString()} → $${curr.fixedExpense.toLocaleString()}；${periodNote}）`,
      impactAmount: curr.fixedExpense - prev.fixedExpense,
      deltaPct: growth,
      comparisonMode,
      comparisonLabel: periodNote,
      recordIds: expenseIdsInWindow(rows, currWin.start, currWin.end),
    });
  }

  const merchantInsights = merchantTrendsToInsights(
    computeMerchantTrends(rows, targetMonth, asOf),
    scopeTag,
    periodNote,
    comparisonMode,
  );
  insights.push(...merchantInsights);

  insights.push(
    ...detectOutlierTransactions(rows, targetMonth, asOf, {
      scopeTag,
      comparisonLabel: periodNote,
    }),
  );

  return rankInsights(insights, 12);
}
