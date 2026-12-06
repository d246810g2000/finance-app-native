/**
 * 健檢規則洞察。
 */
import { RawRecord, BudgetRule, BudgetGlobalConfig } from '../../types';
import { calculateBudgetStatus, includedCategorySpend } from '../budget/budgetService';
import {
  getIncomeExpenseRows,
  inferHealthScopeLabel,
} from './financialHealthScope';
import {
  aggregateMonth,
  HEALTH_DEFAULT_CONFIG,
} from './financialHealthAggregate';
import {
  isExpense,
  monthEnd,
  pctChange,
  recordDate,
  roundMoney,
  toMonthKey,
} from './financialHealthHelpers';
import { shiftMonth } from '../../utils/dateUtils';
import type { HealthInsight, HealthScopeOptions } from './financialHealthTypes';
import {
  getAccountScopedRows,
  investmentContribution,
  savingsRate,
  sumHousingBurdenInMonth,
} from './financialHealthScore';

const DEFAULT_CONFIG = HEALTH_DEFAULT_CONFIG;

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

