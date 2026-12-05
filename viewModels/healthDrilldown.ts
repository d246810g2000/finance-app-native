/**
 * 健檢鑽取：把分數／提醒／結構對應到可開 DetailModal 的交易列表。
 */
import type { BudgetGlobalConfig, BudgetRule, RawRecord, TransformedRecord } from '../types';
import { classifyCashFlowBucket, isInvestmentFeeExpense } from '../services/cashFlowClassification';
import { getProjectGroup } from '../services/budgetService';
import {
  HEALTH_SCORE_WEIGHTS,
  type HealthInsight,
  type HealthScoreBreakdown,
  isHousingBurdenExpense,
  monthEnd,
  monthStart,
  toMonthKey,
} from '../services/financialHealthService';
import { parseFormattedDate } from '../utils/dateUtils';
import { transformRecordsForExport } from '../services/financeService';
import type { AdvanceSummary } from '../services/advanceService';
import { formatRecurringCadence, type RecurringCharge } from '../services/recurringCharges';
import {
  flattenDuplicateRecords,
  flattenUntaggedRecords,
  type DataQualityReport,
  type UntaggedGroup,
} from '../services/dataQualityService';

export type HealthDrilldownResult = {
  title: string;
  subtitle: string;
  records: TransformedRecord[];
};

type ScoreKey = keyof HealthScoreBreakdown;

const SCORE_META: Record<ScoreKey, { label: string; hint: string }> = {
  livingSurplus: {
    label: '生活結餘',
    hint: '以生活收入−生活支出計算；≥20% 滿分。下列為本月生活支出。',
  },
  stability: {
    label: '支出波動',
    hint: '跟上個月的生活支出比，只有本月衝高才扣分。進行中的月份先推估還會持續的支出。',
  },
  spendControl: {
    label: '預算暴衝',
    hint: '有預算看超支；沒有預算則跟前 6 個月生活支出中位數比，只扣超支。',
  },
  housingBurden: {
    label: '住房固定',
    hint: '房貸＋住家固定費佔生活收入。下列為本月住房／固定相關支出。',
  },
  investmentHabit: {
    label: '投資投入',
    hint: '投資收入，加上扣除手續費後的理財投入，佔生活收入。',
  },
};

function recordDate(r: TransformedRecord): Date {
  return parseFormattedDate(String(r['日期'] || ''));
}

function inMonth(r: TransformedRecord, targetMonth: Date): boolean {
  const d = recordDate(r);
  if (Number.isNaN(d.getTime())) return false;
  return d.getFullYear() === targetMonth.getFullYear() && d.getMonth() === targetMonth.getMonth();
}

function isExpense(r: TransformedRecord): boolean {
  return r['記錄類型'] === '支出';
}

function isIncome(r: TransformedRecord): boolean {
  return r['記錄類型'] === '收入';
}

function cashBucket(r: TransformedRecord) {
  return classifyCashFlowBucket(r['記錄類型'], r['主類別'] || '', r['子類別'] || '');
}

function sortByAbsAmount(records: TransformedRecord[]): TransformedRecord[] {
  return [...records].sort((a, b) => Math.abs(b['金額'] || 0) - Math.abs(a['金額'] || 0));
}

function monthRows(rows: TransformedRecord[], targetMonth: Date): TransformedRecord[] {
  return rows.filter((r) => inMonth(r, targetMonth));
}

function livingExpenses(rows: TransformedRecord[]): TransformedRecord[] {
  return rows.filter((r) => isExpense(r) && cashBucket(r) === 'living');
}

function livingIncomes(rows: TransformedRecord[]): TransformedRecord[] {
  return rows.filter((r) => isIncome(r) && cashBucket(r) === 'living');
}

function investmentExpenses(rows: TransformedRecord[]): TransformedRecord[] {
  return rows.filter((r) => isExpense(r) && cashBucket(r) === 'investment');
}

function investmentActivity(rows: TransformedRecord[]): TransformedRecord[] {
  return rows.filter((r) => {
    if (cashBucket(r) !== 'investment') return false;
    if (isIncome(r)) return true;
    return isExpense(r) && !isInvestmentFeeExpense(r['主類別'] || '', r['子類別'] || '');
  });
}

function categoryExpenses(rows: TransformedRecord[], category: string): TransformedRecord[] {
  return rows.filter((r) => isExpense(r) && (r['主類別'] || '') === category);
}

function result(title: string, hint: string, records: TransformedRecord[]): HealthDrilldownResult {
  const sorted = sortByAbsAmount(records);
  return {
    title,
    subtitle: sorted.length ? `${hint} · ${sorted.length} 筆` : `${hint} · 尚無對應交易`,
    records: sorted,
  };
}

/** 分數五維 → 說明 + 相關交易 */
export function buildScoreDrilldown({
  scoreKey,
  score,
  rows,
  targetMonth,
  budgetConfig,
  budgets,
}: {
  scoreKey: ScoreKey;
  score: number;
  rows: TransformedRecord[];
  targetMonth: Date;
  budgetConfig: BudgetGlobalConfig;
  budgets: BudgetRule[];
}): HealthDrilldownResult {
  const meta = SCORE_META[scoreKey];
  const max = HEALTH_SCORE_WEIGHTS[scoreKey];
  const month = monthRows(rows, targetMonth);
  const title = `${meta.label} ${score}/${max}`;

  if (scoreKey === 'housingBurden') {
    return result(
      title,
      meta.hint,
      month.filter((r) => isExpense(r) && isHousingBurdenExpense(r, budgetConfig)),
    );
  }
  if (scoreKey === 'investmentHabit') {
    return result(title, meta.hint, investmentActivity(month));
  }
  if (scoreKey === 'spendControl' && budgets.length > 0) {
    const overCats = budgets
      .filter((b) => {
        const spent = categoryExpenses(month, b.category).reduce((s, r) => s + Math.abs(r['金額'] || 0), 0);
        return b.monthlyLimit > 0 && spent > b.monthlyLimit;
      })
      .map((b) => b.category);
    if (overCats.length) {
      return result(
        title,
        meta.hint,
        month.filter((r) => isExpense(r) && overCats.includes(r['主類別'] || '')),
      );
    }
  }
  return result(title, meta.hint, livingExpenses(month));
}

/** 規則提醒 → 相關交易 */
export function buildInsightDrilldown({
  insight,
  rows,
  targetMonth,
  budgetConfig,
}: {
  insight: HealthInsight;
  rows: TransformedRecord[];
  targetMonth: Date;
  budgetConfig: BudgetGlobalConfig;
}): HealthDrilldownResult {
  const month = monthRows(rows, targetMonth);
  const id = insight.id;

  if (id.startsWith('cat-rise-')) {
    const cat = id.slice('cat-rise-'.length);
    return result(insight.title, '本月該類別支出', categoryExpenses(month, cat));
  }
  if (id.startsWith('over-budget-')) {
    const cat = id.slice('over-budget-'.length);
    return result(insight.title, '本月該類別支出', categoryExpenses(month, cat));
  }
  if (id === 'high-housing-burden') {
    return result(
      insight.title,
      '本月住房／固定負擔',
      month.filter((r) => isExpense(r) && isHousingBurdenExpense(r, budgetConfig)),
    );
  }
  if (id === 'low-investment-habit') {
    return result(insight.title, '本月投資支出', investmentExpenses(month));
  }
  if (id === 'low-living-surplus' || id === 'living-spend-spike') {
    return result(insight.title, '本月生活支出', livingExpenses(month));
  }
  if (id === 'low-savings' || id === 'expense-gt-income' || id === 'expense-no-income' || id === 'neg-cashflow-2m') {
    return result(insight.title, '本月支出', month.filter(isExpense));
  }
  if (id === 'fixed-up-20') {
    return result(
      insight.title,
      '本月固定支出專案',
      month.filter((r) => isExpense(r) && getProjectGroup(r['專案'] || '', budgetConfig) === 'fixed'),
    );
  }
  if (id.startsWith('merchant-freq-')) {
    const merchant = id.slice('merchant-freq-'.length);
    const weekEnd = monthEnd(targetMonth);
    const weekStart = new Date(weekEnd);
    weekStart.setDate(weekStart.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);
    const records = month.filter((r) => {
      if (!isExpense(r)) return false;
      if ((r['商家'] || '').trim() !== merchant) return false;
      const d = recordDate(r);
      return !Number.isNaN(d.getTime()) && d >= weekStart && d <= weekEnd;
    });
    return result(insight.title, '近 7 天該商家', records);
  }

  return result(insight.title, insight.detail, month.filter(isExpense));
}

/** 支出結構類別 */
export function buildCategoryDrilldown({
  category,
  rows,
  targetMonth,
}: {
  category: string;
  rows: TransformedRecord[];
  targetMonth: Date;
}): HealthDrilldownResult {
  return result(
    `${category} 支出`,
    `${toMonthKey(targetMonth)} 明細`,
    categoryExpenses(monthRows(rows, targetMonth), category),
  );
}

/** 總覽 KPI */
export function buildKpiDrilldown({
  kind,
  rows,
  targetMonth,
}: {
  kind: 'income' | 'expense' | 'net';
  rows: TransformedRecord[];
  targetMonth: Date;
}): HealthDrilldownResult {
  const month = monthRows(rows, targetMonth);
  if (kind === 'income') {
    return result('收入明細', `${toMonthKey(targetMonth)}`, month.filter(isIncome));
  }
  if (kind === 'expense') {
    return result('支出明細', `${toMonthKey(targetMonth)}`, month.filter(isExpense));
  }
  return result('收支明細', `${toMonthKey(targetMonth)}`, month);
}

/** 固定扣款／即將付款：同商家本月（或當期）支出 */
export function buildMerchantMonthDrilldown({
  merchant,
  rows,
  targetMonth,
  title,
}: {
  merchant: string;
  rows: TransformedRecord[];
  targetMonth: Date;
  title?: string;
}): HealthDrilldownResult {
  const records = monthRows(rows, targetMonth).filter(
    (r) => isExpense(r) && (r['商家'] || '').trim() === merchant,
  );
  return result(title || merchant, `${toMonthKey(targetMonth)} 同商家`, records);
}

function fallbackLabel(merchant: string, category: string, sub: string): string {
  const synthetic = category && sub ? `${category}-${sub}` : '';
  if (merchant && merchant !== synthetic) return merchant;
  return sub || category || '週期扣款';
}

function latestByDate(records: TransformedRecord[]): TransformedRecord | undefined {
  return [...records].sort((a, b) => recordDate(b).getTime() - recordDate(a).getTime())[0];
}

/** 一組固定扣款的歷次交易（不限本月）。 */
export function buildRecurringDrilldown({
  charge,
  rows,
}: {
  charge: RecurringCharge;
  rows: TransformedRecord[];
}): HealthDrilldownResult {
  const ids = new Set(charge.recordIds);
  const matched = ids.size
    ? rows.filter((row) => row.id != null && ids.has(String(row.id)))
    : rows.filter((row) => isExpense(row) && fallbackLabel(row['商家'] || '', row['主類別'] || '', row['子類別'] || '') === charge.merchant);
  const sourceLabel = charge.source === 'periodic' ? 'AndroMoney 週期' : '節奏偵測';
  return result(
    charge.merchant,
    `${sourceLabel} · ${formatRecurringCadence(charge)} · ${charge.occurrences} 筆 · 下次 ${charge.nextDate}`,
    matched,
  );
}

/** 即將扣款：各序列最近一次支出，方便對回來源。 */
export function buildUpcomingDrilldown({
  charges,
  rows,
}: {
  charges: RecurringCharge[];
  rows: TransformedRecord[];
}): HealthDrilldownResult {
  const latest: TransformedRecord[] = [];
  for (const charge of charges) {
    const last = latestByDate(buildRecurringDrilldown({ charge, rows }).records);
    if (last) latest.push(last);
  }
  return result(
    '即將扣款',
    charges.map((charge) => `${charge.nextDate} ${charge.merchant}`).join(' · ') || '45 天內沒有即將扣款',
    latest,
  );
}

/** 生活／投資拆分列 */
export function buildCashFlowSplitDrilldown({
  kind,
  rows,
  targetMonth,
}: {
  kind:
    | 'livingIncome'
    | 'livingExpense'
    | 'investmentIncome'
    | 'investmentExpense';
  rows: TransformedRecord[];
  targetMonth: Date;
}): HealthDrilldownResult {
  const month = monthRows(rows, targetMonth);
  const labels = {
    livingIncome: '生活收入',
    livingExpense: '生活支出',
    investmentIncome: '投資收入',
    investmentExpense: '投資支出',
  } as const;
  if (kind === 'livingIncome') return result(labels[kind], toMonthKey(targetMonth), livingIncomes(month));
  if (kind === 'livingExpense') return result(labels[kind], toMonthKey(targetMonth), livingExpenses(month));
  if (kind === 'investmentIncome') {
    return result(
      labels[kind],
      toMonthKey(targetMonth),
      month.filter((r) => isIncome(r) && cashBucket(r) === 'investment'),
    );
  }
  return result(labels[kind], toMonthKey(targetMonth), investmentExpenses(month));
}

export { SCORE_META };

/** 代墊明細：收入列是收回、支出列是墊付，兩側都不進收支 KPI。 */
export function buildAdvanceDrilldown({
  summary,
}: {
  summary: AdvanceSummary;
}): HealthDrilldownResult {
  const money = (value: number) => `$${Math.round(value).toLocaleString()}`;
  return result(
    '代墊明細',
    `墊付 ${money(summary.paidTotal)}（${summary.paidCount} 筆）· 收回 ${money(summary.recoveredTotal)}（${summary.recoveredCount} 筆）· 未收回 ${money(summary.outstanding)}`,
    transformRecordsForExport(summary.records),
  );
}

/**
 * 重複候選明細。
 *
 * 刻意不排序（`result` 會按金額排），讓同一組的紀錄相鄰；
 * DetailModal 預設按日期排序且是穩定排序，同組同日就會保持相鄰。
 */
export function buildDuplicateCandidateDrilldown({
  report,
}: {
  report: DataQualityReport;
}): HealthDrilldownResult {
  const rows = transformRecordsForExport(flattenDuplicateRecords(report));
  const groups = report.duplicateGroups.length;
  return {
    title: '重複記帳候選',
    subtitle: groups > 0
      ? `${groups} 組 · 同日、同額、同分類、同帳戶、同專案 · 相鄰兩筆為一組`
      : '沒有發現重複候選',
    records: rows,
  };
}

/** 未標專案支出：只在這裡列出，不影響上方 KPI（KPI 已按個人份額計算）。 */
export function buildUntaggedDrilldown({
  report,
  records,
  excludedAccounts,
}: {
  report: DataQualityReport;
  records: RawRecord[];
  excludedAccounts?: readonly string[];
}): HealthDrilldownResult {
  const money = (value: number) => `$${Math.round(value).toLocaleString()}`;
  const rows = transformRecordsForExport(
    flattenUntaggedRecords(records, { excludedAccounts }),
  );
  return result(
    '未標專案的支出',
    `${money(report.untagged.amountTwd)} · 佔支出 ${(report.untagged.share * 100).toFixed(0)}%`,
    rows,
  );
}

/** 單一未標分類的明細；資料只供檢視，修正請回 AndroMoney。 */
export function buildUntaggedGroupDrilldown(group: UntaggedGroup): HealthDrilldownResult {
  return result(
    `${group.label}（未標專案）`,
    `$${Math.round(group.amountTwd).toLocaleString()}`,
    transformRecordsForExport(group.records),
  );
}


