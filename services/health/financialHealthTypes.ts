/**
 * 財務健檢共用型別與權重常數（無計算邏輯）。
 */
import type { TransformedRecord } from '../../types';
import type { CashFlowSplit } from './cashFlowClassification';

export type { RecurringCharge, UpcomingPayment } from './recurringCharges';

// ─── Weights（寫死、可測）───
/** 總分 100：偏警示力；口徑跟隨專案歸屬（全部／個人／共享） */
export const HEALTH_SCORE_WEIGHTS = {
  livingSurplus: 25,
  stability: 20,
  spendControl: 20,
  housingBurden: 15,
  investmentHabit: 20,
} as const;

export type HealthScoreBreakdown = {
  livingSurplus: number;
  stability: number;
  spendControl: number;
  housingBurden: number;
  investmentHabit: number;
};

export type MonthlyKpi = {
  income: number;
  expense: number;
  net: number;
  savingsRate: number | null;
  netVsPrevMonth: number;
  topExpenseCategory: string | null;
  topExpenseAmount: number;
};

export type HealthScoreResult = {
  score: number | null;
  insufficientData: boolean;
  breakdown: HealthScoreBreakdown;
  kpi: MonthlyKpi;
  monthKey: string;
};

export type CashflowMonth = {
  monthKey: string;
  income: number;
  fixedExpense: number;
  variableExpense: number;
  remainder: number;
};

export type CashFlowSplitMonth = CashflowMonth & {
  livingIncome: number;
  investmentIncome: number;
  livingExpense: number;
  investmentExpense: number;
  livingNet: number;
  investmentNet: number;
};

export type CategoryShare = {
  name: string;
  amount: number;
  pct: number;
  prevAmount: number;
  deltaPct: number | null;
};

export type SavingsMonth = {
  monthKey: string;
  income: number;
  expense: number;
  net: number;
  savingsRate: number | null;
};

export type SavingsAnalysis = {
  months: SavingsMonth[];
  /** 期間合計的現金結餘率，不是每月比率的算術平均。 */
  averageRate: number | null;
  best: SavingsMonth | null;
  worst: SavingsMonth | null;
};

export type CategoryTrendPoint = {
  monthKey: string;
  amount: number;
};

export type InsightKind =
  | 'category_trend'
  | 'budget'
  | 'cashflow'
  | 'merchant_trend'
  | 'merchant_freq'
  | 'outlier_txn'
  | 'yoy'
  | 'housing'
  | 'other';

export type InsightComparisonMode =
  | 'same-elapsed'
  | 'full-month'
  | 'projected'
  | 'trailing-window';

export type HealthInsight = {
  id: string;
  severity: 'info' | 'warning' | 'danger';
  kind: InsightKind;
  title: string;
  detail: string;
  /** 影響金額（排序用） */
  impactAmount?: number;
  /** 小數：0.32 = +32%；無法比較為 null */
  deltaPct?: number | null;
  comparisonMode?: InsightComparisonMode;
  comparisonLabel?: string;
  subjectKey?: string;
  /** TransformedRecord.id；可含比較期證據列 */
  recordIds?: string[];
};


export type BehaviorStats = {
  byWeekday: { label: string; amount: number }[];
  byMonthThird: { label: string; amount: number }[];
  byHourBucket: { label: string; amount: number }[] | null;
  hasReliableTime: boolean;
  largestTxn: { amount: number; merchant: string; date: string } | null;
  maxSpendDay: { date: string; amount: number } | null;
  avgDaily: number;
  avgTxn: number;
  txnCount: number;
};

export type MonthlyReport = {
  monthKey: string;
  income: number;
  expense: number;
  net: number;
  incomeDeltaPct: number | null;
  expenseDeltaPct: number | null;
  netDeltaPct: number | null;
  topCategory: string | null;
  savingsRate: number | null;
};

export type Achievement = {
  id: string;
  title: string;
  detail: string;
  unlocked: boolean;
};

/** 與資產頁帳戶範圍相同：全部、個人帳戶、共享帳戶。 */
export type MonthlyAggregate = {
  income: number;
  expense: number;
  fixedExpense: number;
  variableExpense: number;
  categoryTotals: Record<string, number>;
  /** 收入來源（顯示用標籤 → 金額） */
  incomeCategoryTotals: Record<string, number>;
  expenseCount: number;
  /** 依分類區分（不看專案）：生活 vs 投資現金流 */
  cashFlowSplit: CashFlowSplit;
};

export type HealthOwnership = 'all' | 'personal' | 'shared';

export type HealthScopeOptions = {
  /** 未設定或 all = 不依帳戶範圍過濾 */
  ownership?: HealthOwnership;
  /** 資產頁隱藏的帳戶，各範圍都不計入。 */
  excludedAccounts?: string[];
  /** 這些專案以 50% 計入。 */
  splitProjects?: string[];
  /** 日常健檢時排除的資本／事件專案；專案口徑時改為只保留這些 */
  excludedProjects?: string[];
  /** 排除或（專案口徑下）納入 YYMMDD-名稱 格式的旅遊專案 */
  excludeTravelProjects?: boolean;
  /**
   * daily：排除資本／事件／旅遊。
   * project：只留這些。
   * all：不過濾專案。
   * 未設定時維持原本的排除行為。
   */
  projectLens?: 'daily' | 'project' | 'all';
  /**
   * 尚未套用專案排除的收支列（歸屬／分帳可再套用）。
   * 住房負擔需計入「房屋購置」時使用。
   */
  basePreparedRows?: TransformedRecord[];
  /** 內部快取：避免同一張健檢頁重複轉換完整紀錄 */
  preparedRows?: TransformedRecord[];
  /** 分數用的「今天」。進行中的月份會依這一天推估還會持續的支出。 */
  asOf?: Date;
  /** 內部標記：preparedRows 已套用歸屬／專案篩選 */
  scopeApplied?: boolean;
  /** 內部快取：每個月份只聚合一次 */
  monthlyCache?: Map<string, MonthlyAggregate>;
};

export type CashflowSankeyColorKey =
  | 'income'
  | 'expense'
  | 'variable'
  | 'fixed'
  | 'invest'
  | 'surplus'
  | 'deficit';

export type CashflowSankeyNode = {
  id: string;
  label: string;
  amount: number;
  kind: 'source' | 'hub' | 'destination';
  colorKey: CashflowSankeyColorKey;
};

export type CashflowSankeyLink = {
  id: string;
  sourceId: string;
  targetId: string;
  amount: number;
  colorKey: CashflowSankeyColorKey;
};

export type CashflowSankeySlice = {
  id: string;
  label: string;
  amount: number;
  pctOfIncome: number | null;
  colorKey: CashflowSankeyColorKey;
};

export type CashflowSankey = {
  monthKey: string;
  income: number;
  expense: number;
  livingExpense: number;
  investmentExpense: number;
  remainder: number;
  expenseRatio: number | null;
  nodes: CashflowSankeyNode[];
  links: CashflowSankeyLink[];
  sources: CashflowSankeySlice[];
  destinations: CashflowSankeySlice[];
};
