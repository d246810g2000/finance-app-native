/**
 * 逐月健檢：個人 vs 共享分開檢視（data/AndroMoney.csv）
 * 用法：npx jest __tests__/monthlyHealthScopeReview.fixture.test.ts --no-coverage
 */
import * as fs from 'fs';
import * as path from 'path';
import { parseCsvData } from '../../services/records/csvImportService';
import {
  aggregateMonth,
  buildMonthlyAggregateCache,
  computeHealthScore,
  evaluateHealthRules,
  getIncomeExpenseRows,
  applyHealthScope,
  toMonthKey,
  type HealthScopeOptions,
} from '../../services/health/financialHealthService';
import type { BudgetGlobalConfig, RawRecord } from '../../types';

const FIXTURE = path.join(__dirname, '..', '..', 'data', 'AndroMoney.csv');
const OUT = path.join(__dirname, '..', '..', 'data', 'monthly-health-scope-review.json');

const CONFIG: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '共同開銷', '住家支出'],
  splitProjects: ['共同開銷', '住家支出', '裝潢家具', '房屋購置'],
  projectGroups: { 住家支出: 'fixed' },
  builtInSplitsVersion: 2,
};

const FROM = '2024-06'; // 共同開銷／住家語意較完整後

function monthDate(key: string): Date {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1);
}

function listMonthKeys(records: RawRecord[], from: string): string[] {
  const set = new Set<string>();
  for (const r of records) {
    const d = String(r['日期'] || '').replace(/\D/g, '');
    if (d.length < 6) continue;
    const key = `${d.slice(0, 4)}-${d.slice(4, 6)}`;
    if (key >= from) set.add(key);
  }
  return [...set].sort();
}

function topEntries(map: Record<string, number>, n = 5) {
  return Object.entries(map)
    .map(([k, v]) => ({ name: k, amount: Math.round(v) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, n);
}

function flagsForMonth(row: {
  month: string;
  ownership: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number | null;
  livingIncome: number;
  livingExpense: number;
  livingNet: number;
  topExpense: { name: string; amount: number }[];
  topIncome: { name: string; amount: number }[];
  insights: { severity: string; title: string; detail: string }[];
  prevExpense?: number;
  medExpense?: number;
}) {
  const flags: { severity: 'high' | 'medium' | 'info'; kind: string; detail: string }[] = [];
  const { income, expense, net, livingIncome, livingExpense, livingNet, savingsRate } = row;

  if (income === 0 && expense > 5000) {
    flags.push({
      severity: 'medium',
      kind: 'no_income_with_spend',
      detail: `無收入但支出 $${expense.toLocaleString()}`,
    });
  }
  if (livingIncome > 0 && livingNet / livingIncome < -0.2) {
    flags.push({
      severity: 'high',
      kind: 'deep_deficit',
      detail: `生活結餘率 ${((livingNet / livingIncome) * 100).toFixed(0)}%（收 $${Math.round(livingIncome).toLocaleString()}／支 $${Math.round(livingExpense).toLocaleString()}）`,
    });
  } else if (net < -50000) {
    flags.push({
      severity: 'high',
      kind: 'large_deficit',
      detail: `淨額 −$${Math.abs(net).toLocaleString()}`,
    });
  }
  if (row.prevExpense && row.prevExpense > 0 && expense > row.prevExpense * 1.8 && expense - row.prevExpense > 15000) {
    flags.push({
      severity: 'high',
      kind: 'mom_spike',
      detail: `支出較上月暴增 ${(((expense / row.prevExpense) - 1) * 100).toFixed(0)}%（$${row.prevExpense.toLocaleString()} → $${expense.toLocaleString()}）`,
    });
  }
  if (row.medExpense && row.medExpense > 0 && expense > row.medExpense * 2.2 && expense > 30000) {
    flags.push({
      severity: 'medium',
      kind: 'vs_median_spike',
      detail: `支出為中位數 ${ (expense / row.medExpense).toFixed(1)} 倍（中位 $${Math.round(row.medExpense).toLocaleString()}）`,
    });
  }
  if (savingsRate !== null && savingsRate > 85 && income > 20000) {
    flags.push({
      severity: 'info',
      kind: 'very_high_savings',
      detail: `儲蓄率 ${savingsRate.toFixed(0)}%（可能有大額理賠／獎金／非經常收入）`,
    });
  }
  for (const t of row.topExpense.slice(0, 3)) {
    if (expense > 0 && t.amount / expense >= 0.45 && t.amount >= 30000) {
      flags.push({
        severity: 'medium',
        kind: 'category_concentration',
        detail: `支出集中「${t.name}」$${t.amount.toLocaleString()}（${((t.amount / expense) * 100).toFixed(0)}%）`,
      });
    }
  }
  for (const t of row.topIncome.slice(0, 3)) {
    if (income > 0 && t.amount / income >= 0.5 && t.amount >= 50000 && !/薪資|公司/.test(t.name)) {
      flags.push({
        severity: 'info',
        kind: 'unusual_income',
        detail: `收入大宗「${t.name}」$${t.amount.toLocaleString()}`,
      });
    }
  }
  for (const i of row.insights) {
    if (i.severity === 'danger' || i.severity === 'warning') {
      flags.push({
        severity: i.severity === 'danger' ? 'high' : 'medium',
        kind: 'rule',
        detail: `${i.title}：${i.detail}`,
      });
    }
  }
  return flags;
}

describe('逐月健檢個人／共享', () => {
  it('產出報告', () => {
    expect(fs.existsSync(FIXTURE)).toBe(true);
    const records = parseCsvData(fs.readFileSync(FIXTURE, 'utf8'));
    const months = listMonthKeys(records, FROM);
    const prepared = getIncomeExpenseRows(records, { splitProjects: CONFIG.splitProjects });

    const ownerships: Array<'personal' | 'shared'> = ['personal', 'shared'];
    const series: Record<string, any[]> = { personal: [], shared: [] };

    for (const ownership of ownerships) {
      const scope: HealthScopeOptions = {
        ownership,
        splitProjects: CONFIG.splitProjects,
        preparedRows: prepared,
      };
      const scoped = applyHealthScope(prepared, { ...scope, preparedRows: undefined });
      const cache = buildMonthlyAggregateCache(scoped, CONFIG);
      const expenses: number[] = [];

      for (const key of months) {
        const target = monthDate(key);
        const agg = aggregateMonth(scoped, target, CONFIG, cache);
        const score = computeHealthScore(records, target, CONFIG, [], {
          ...scope,
          preparedRows: scoped,
          scopeApplied: true,
          monthlyCache: cache,
        });
        const insights = evaluateHealthRules(records, target, CONFIG, [], {
          ...scope,
          preparedRows: scoped,
          scopeApplied: true,
          monthlyCache: cache,
        });
        const living = agg.cashFlowSplit;
        const income = Math.round(agg.income);
        const expense = Math.round(agg.expense);
        const net = income - expense;
        const savingsRate =
          income > 0 ? Math.round(((income - expense) / income) * 1000) / 10 : null;
        const row = {
          month: key,
          ownership,
          score: score.score,
          income,
          expense,
          net,
          savingsRate,
          livingIncome: Math.round(living.livingIncome),
          livingExpense: Math.round(living.livingExpense),
          livingNet: Math.round(living.livingNet),
          investmentIncome: Math.round(living.investmentIncome),
          investmentExpense: Math.round(living.investmentExpense),
          expenseCount: agg.expenseCount,
          topExpense: topEntries(agg.categoryTotals, 5),
          topIncome: topEntries(agg.incomeCategoryTotals, 5),
          insights: insights.map((i) => ({
            severity: i.severity,
            title: i.title,
            detail: i.detail,
          })),
        };
        series[ownership].push(row);
        expenses.push(expense);
      }

      // 補上對上月／中位數的 flag
      const med = (() => {
        const s = [...expenses].filter((x) => x > 0).sort((a, b) => a - b);
        if (!s.length) return 0;
        const m = Math.floor(s.length / 2);
        return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
      })();
      series[ownership] = series[ownership].map((row, idx) => {
        const prevExpense = idx > 0 ? series[ownership][idx - 1].expense : undefined;
        const flags = flagsForMonth({ ...row, prevExpense, medExpense: med });
        return { ...row, flags };
      });
    }

    const weird = [];
    for (const ownership of ownerships) {
      for (const row of series[ownership]) {
        for (const f of row.flags) {
          if (f.severity === 'info' && f.kind === 'very_high_savings') continue;
          weird.push({
            month: row.month,
            ownership,
            score: row.score,
            income: row.income,
            expense: row.expense,
            net: row.net,
            ...f,
            topExpense: row.topExpense.slice(0, 3),
            topIncome: row.topIncome.slice(0, 3),
          });
        }
      }
    }
    weird.sort((a, b) => {
      const sev = { high: 0, medium: 1, info: 2 } as const;
      return sev[a.severity as keyof typeof sev] - sev[b.severity as keyof typeof sev]
        || b.month.localeCompare(a.month);
    });

    const report = {
      generatedAt: new Date().toISOString(),
      source: 'data/AndroMoney.csv',
      from: FROM,
      through: months[months.length - 1] || null,
      note: '口徑對齊健檢頁：分帳專案 50%；個人排除旅遊／未標專案／家庭共用專案；共享含共同開銷／住家／裝潢／購屋與共享帳戶',
      monthCount: months.length,
      weird: weird.slice(0, 80),
      personal: series.personal,
      shared: series.shared,
    };
    fs.writeFileSync(OUT, JSON.stringify(report, null, 2), 'utf8');
    // eslint-disable-next-line no-console
    console.log(`[monthly-health] wrote ${OUT} months=${months.length} weird=${weird.length}`);
    expect(months.length).toBeGreaterThan(0);
  });
});
