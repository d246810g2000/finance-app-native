/**
 * 健檢指標可解釋文案：期間／口徑／公式／排除／筆數。
 * 不含 JSX；明細列表仍由 features/health/healthDrilldown 負責。
 */
import { HEALTH_SCORE_WEIGHTS, type HealthScoreBreakdown } from './financialHealthTypes';
import { toMonthKey } from './financialHealthHelpers';
import { monthProgress } from './monthProgress';

export type MetricExplainKind =
  | 'scoreTotal'
  | 'scoreLivingSurplus'
  | 'scoreStability'
  | 'scoreSpendControl'
  | 'scoreHousingBurden'
  | 'scoreInvestmentHabit'
  | 'kpiIncome'
  | 'kpiExpense'
  | 'kpiNet'
  | 'livingNet'
  | 'investmentNet'
  | 'savingsRate'
  | 'avgDaily';

export type MetricExplanation = {
  kind: MetricExplainKind;
  label: string;
  displayValue: string;
  periodLabel: string;
  scopeLabel: string;
  formula: string;
  exclusions: string[];
  notes: string[];
  /** null＝未提供；0＝確定零筆 */
  sourceCount: number | null;
  /** 是否預期有「查看明細」 */
  hasDrilldown: boolean;
};

export type MetricExplainContext = {
  targetMonth: Date;
  asOf?: Date;
  scopeLabel: string;
  breakdown: HealthScoreBreakdown;
  score: number | null;
  kpi: { income: number; expense: number; net: number };
  cashFlowSplit: {
    livingIncome: number;
    livingExpense: number;
    livingNet: number;
    investmentIncome: number;
    investmentExpense: number;
    investmentNet: number;
  };
  savingsAverageRate: number | null;
  avgDailyExpense: number;
  txnCount: number;
  /** 各 drilldown／KPI 對應筆數；缺省用 txnCount 或 0 */
  sourceCounts?: Partial<Record<MetricExplainKind, number>>;
};

function money(value: number): string {
  const rounded = Math.round(value);
  const abs = Math.abs(rounded).toLocaleString('zh-TW');
  return rounded < 0 ? `-$${abs}` : `$${abs}`;
}

function pct(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  return `${value.toFixed(1)}%`;
}

function periodLabelFor(targetMonth: Date, asOf: Date): string {
  const key = toMonthKey(targetMonth);
  const progress = monthProgress(targetMonth, asOf);
  if (progress.state === 'closed') return key;
  if (progress.state === 'future') return `${key}（尚未開始）`;
  return `${key}（截至日 ${progress.elapsed}/${progress.total}，MTD）`;
}

const COMMON_EXCLUSIONS = [
  'SYSTEM／轉帳不計入收支',
  '代付與代墊回款不進 KPI',
  '未知幣別排除加總',
];

function scoreNote(score: number, max: number): string {
  return `目前 ${score}／滿分 ${max}`;
}

export function buildMetricExplanation(
  kind: MetricExplainKind,
  ctx: MetricExplainContext,
): MetricExplanation {
  const asOf = ctx.asOf ?? new Date();
  const periodLabel = periodLabelFor(ctx.targetMonth, asOf);
  const counts = ctx.sourceCounts ?? {};
  const base = {
    periodLabel,
    scopeLabel: ctx.scopeLabel,
    exclusions: [...COMMON_EXCLUSIONS],
  };

  switch (kind) {
    case 'scoreTotal': {
      const w = HEALTH_SCORE_WEIGHTS;
      return {
        ...base,
        kind,
        label: '財務健檢分數',
        displayValue: ctx.score === null ? '—' : String(ctx.score),
        formula: `生活結餘(${w.livingSurplus})＋支出波動(${w.stability})＋預算暴衝(${w.spendControl})＋住房固定(${w.housingBurden})＋投資投入(${w.investmentHabit})＝100`,
        notes: [
          '分數偏警示力，不是信用評等',
          '進行中月份會依已過天數推估生活支出再計分',
        ],
        sourceCount: counts.scoreTotal ?? null,
        hasDrilldown: false,
      };
    }
    case 'scoreLivingSurplus': {
      const max = HEALTH_SCORE_WEIGHTS.livingSurplus;
      return {
        ...base,
        kind,
        label: '生活結餘分',
        displayValue: `${ctx.breakdown.livingSurplus}/${max}`,
        formula: '生活收入 − 生活支出；結餘率 ≥20% 滿分，依級距扣分',
        notes: [
          scoreNote(ctx.breakdown.livingSurplus, max),
          `本月生活結餘 ${money(ctx.cashFlowSplit.livingNet)}`,
        ],
        exclusions: [...COMMON_EXCLUSIONS, '投資桶收支不進生活結餘'],
        sourceCount: counts.scoreLivingSurplus ?? counts.livingNet ?? null,
        hasDrilldown: true,
      };
    }
    case 'scoreStability': {
      const max = HEALTH_SCORE_WEIGHTS.stability;
      return {
        ...base,
        kind,
        label: '支出波動分',
        displayValue: `${ctx.breakdown.stability}/${max}`,
        formula: '本月生活支出（進行中月先推估）對上月比；僅支出衝高扣分',
        notes: [scoreNote(ctx.breakdown.stability, max)],
        sourceCount: counts.scoreStability ?? null,
        hasDrilldown: true,
      };
    }
    case 'scoreSpendControl': {
      const max = HEALTH_SCORE_WEIGHTS.spendControl;
      return {
        ...base,
        kind,
        label: '預算暴衝分',
        displayValue: `${ctx.breakdown.spendControl}/${max}`,
        formula: '有預算看超支；無預算則對近 6 個月生活支出中位數，只扣超支',
        notes: [scoreNote(ctx.breakdown.spendControl, max)],
        sourceCount: counts.scoreSpendControl ?? null,
        hasDrilldown: true,
      };
    }
    case 'scoreHousingBurden': {
      const max = HEALTH_SCORE_WEIGHTS.housingBurden;
      return {
        ...base,
        kind,
        label: '住房固定分',
        displayValue: `${ctx.breakdown.housingBurden}/${max}`,
        formula: '（房貸＋住家／固定專案支出）÷ 生活收入；負擔越高分越低',
        notes: [scoreNote(ctx.breakdown.housingBurden, max)],
        exclusions: [...COMMON_EXCLUSIONS, '住房相關專案在日常口徑仍會計入'],
        sourceCount: counts.scoreHousingBurden ?? null,
        hasDrilldown: true,
      };
    }
    case 'scoreInvestmentHabit': {
      const max = HEALTH_SCORE_WEIGHTS.investmentHabit;
      return {
        ...base,
        kind,
        label: '投資投入分',
        displayValue: `${ctx.breakdown.investmentHabit}/${max}`,
        formula: '（投資收入＋理財投入 − 手續費）÷ 生活收入',
        notes: [scoreNote(ctx.breakdown.investmentHabit, max)],
        sourceCount: counts.scoreInvestmentHabit ?? null,
        hasDrilldown: true,
      };
    }
    case 'kpiIncome':
      return {
        ...base,
        kind,
        label: '收入',
        displayValue: money(ctx.kpi.income),
        formula: '本月收入列加總（所得口徑；不含期初／代付回款／轉帳）',
        notes: [],
        sourceCount: counts.kpiIncome ?? null,
        hasDrilldown: true,
      };
    case 'kpiExpense':
      return {
        ...base,
        kind,
        label: '支出',
        displayValue: money(ctx.kpi.expense),
        formula: '本月支出列加總（不含代付／轉帳）',
        notes: [],
        sourceCount: counts.kpiExpense ?? null,
        hasDrilldown: true,
      };
    case 'kpiNet':
      return {
        ...base,
        kind,
        label: '結餘',
        displayValue: money(ctx.kpi.net),
        formula: '收入 − 支出（同一健檢口徑）',
        notes: [`收入 ${money(ctx.kpi.income)} · 支出 ${money(ctx.kpi.expense)}`],
        sourceCount: counts.kpiNet ?? null,
        hasDrilldown: true,
      };
    case 'livingNet':
      return {
        ...base,
        kind,
        label: '生活結餘',
        displayValue: money(ctx.cashFlowSplit.livingNet),
        formula: '生活收入 − 生活支出（現金流三桶的 living）',
        notes: [
          `生活收入 ${money(ctx.cashFlowSplit.livingIncome)}`,
          `生活支出 ${money(ctx.cashFlowSplit.livingExpense)}`,
        ],
        exclusions: [...COMMON_EXCLUSIONS, '投資桶不計入'],
        sourceCount: counts.livingNet ?? null,
        hasDrilldown: true,
      };
    case 'investmentNet':
      return {
        ...base,
        kind,
        label: '投資結餘',
        displayValue: money(ctx.cashFlowSplit.investmentNet),
        formula: '投資收入 − 投資支出（含手續費列）',
        notes: [
          `投資收入 ${money(ctx.cashFlowSplit.investmentIncome)}`,
          `投資支出 ${money(ctx.cashFlowSplit.investmentExpense)}`,
        ],
        sourceCount: counts.investmentNet ?? null,
        hasDrilldown: true,
      };
    case 'savingsRate':
      return {
        ...base,
        kind,
        label: '現金結餘率',
        displayValue: pct(ctx.savingsAverageRate),
        periodLabel: '近 12 個月合計',
        formula: '（期間總收入 − 期間總支出）÷ 期間總收入；不是每月比率的算術平均',
        notes: ['與首頁「現金結餘率」同為期間合計口徑'],
        sourceCount: counts.savingsRate ?? null,
        hasDrilldown: false,
      };
    case 'avgDaily':
      return {
        ...base,
        kind,
        label: '日均支出',
        displayValue: money(ctx.avgDailyExpense),
        formula: '本月支出 ÷ 已過天數（進行中月）或 ÷ 當月天數（完整月）',
        notes: [`本月相關交易 ${ctx.txnCount} 筆`],
        sourceCount: counts.avgDaily ?? ctx.txnCount,
        hasDrilldown: true,
      };
    default: {
      const _exhaustive: never = kind;
      throw new Error(`未知指標：${_exhaustive}`);
    }
  }
}

export function scoreKeyToExplainKind(
  key: keyof HealthScoreBreakdown,
): MetricExplainKind {
  switch (key) {
    case 'livingSurplus':
      return 'scoreLivingSurplus';
    case 'stability':
      return 'scoreStability';
    case 'spendControl':
      return 'scoreSpendControl';
    case 'housingBurden':
      return 'scoreHousingBurden';
    case 'investmentHabit':
      return 'scoreInvestmentHabit';
    default: {
      const _exhaustive: never = key;
      throw new Error(`未知分數維度：${_exhaustive}`);
    }
  }
}

export function kpiKindToExplainKind(kind: 'income' | 'expense' | 'net'): MetricExplainKind {
  if (kind === 'income') return 'kpiIncome';
  if (kind === 'expense') return 'kpiExpense';
  return 'kpiNet';
}
