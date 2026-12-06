/**
 * AndroMoney CSV／SQLite `raw_json` 的來源列。
 * 索引簽名保留是為了容許匯出檔多餘欄；持久化前必須經 `sanitizeRawRecord`。
 * 查詢聚合請優先 `services/core/recordIndex` 的 `NormalizedRecord`。
 */
export interface RawRecord {
  [key: string]: unknown;
  id?: string;
  '日期'?: string;
  '時間'?: string;
  '分類'?: string;
  '主類別'?: string;
  '子分類'?: string;
  '收款(轉入)'?: string;
  '付款(轉出)'?: string;
  '金額'?: string;
  '幣別'?: string;
  '商家(公司)'?: string;
  '專案'?: string;
  '備註'?: string;
  '摘要'?: string;
  /**
   * 僅記憶體內查詢快取（如 `filterAndSortRecords`）。
   * 禁止寫入 SQLite／JSON；讀日期請用 `getRawRecordDate` 或 `RecordIndex`。
   */
  parsedDate?: Date;
  /**
   * @deprecated 舊版本機欄位；讀寫皆由 `sanitizeRawRecord` 剔除。
   */
  postponedToPeriod?: string;
  /** 對帳模式：是否已確認對帳（允許持久化） */
  isReconciled?: boolean;
}

/** 信用卡帳戶設定（結帳日；同群組卡片會共用結帳日對帳） */
export interface CreditCardSettings {
  statementDay: number; // 1–28
  /** 相同非空群組名稱的卡片會一起出現在對帳模式，並共用結帳日 */
  statementGroup?: string;
}

export interface CreditCardSettingsMap {
  [accountName: string]: CreditCardSettings;
}

// A record transformed for exporting to another format
export interface TransformedRecord {
  id?: string; // Transferred from RawRecord
  '帳戶': string;
  '幣種': 'TWD';
  '記錄類型': '收入' | '支出' | '轉帳' | '轉出' | '轉入' | '未知';
  '主類別': string;
  '子類別': string;
  '金額': number;
  '手續費': number;
  '折扣': number;
  '名稱': string;
  '商家': string;
  '日期': string;
  '時間': string;
  '專案': string;
  '描述': string;
  '標籤': string;
  '對象': string;
}

// Summary for a single account
export interface AccountSummary {
  income: number;
  expenditure: number;
  balance: number;
  category?: string; // Original account category
}

// A map of account names to their summaries
export interface AccountsSummaryMap {
  [accountName: string]: AccountSummary;
}

// Data point for the trend chart
export interface TrendDataPoint {
  date: Date;
  income: number;
  expense: number;
  balance: number;
}

// Generic data for pie charts or bar charts
export interface ChartData {
  name: string;
  value: number;
}

// Budget Management Interfaces
export interface BudgetRule {
  id: string;
  category: string;
  monthlyLimit: number;
}

export interface BudgetStatus {
  rule: BudgetRule;
  originalLimit?: number;
  spent: number;
  remaining: number;
  percentage: number;
  status: 'safe' | 'warning' | 'danger' | 'exceeded';
  dailySafeSpend?: number;
}

// 固定支出專案的花費狀態
export interface FixedProjectStatus {
  project: string;
  spent: number;
}

export interface BudgetCalculationResult {
  // 日常預算（category-based，只計算日常專案的支出）
  dailyStatuses: BudgetStatus[];
  dailyUnbudgetedSpent: number;
  totalDailyBudget: number;
  totalDailySpent: number;
  // 固定支出（project-based，計算固定專案的支出）
  fixedProjectStatuses: FixedProjectStatus[];
  totalFixedSpent: number;
  totalFixedBudget: number; // 新增：固定支出總預算
  // 下一個待繳項目
  nextFixedExpense?: {
    name: string;
    amount: number;
    date: string; // MM/DD
  };
  // 全域
  totalSpent: number;
}

export interface BudgetGlobalConfig {
  includedProjects: string[];
  splitProjects: string[];
  /** 內建分帳已套用到第幾版。有值代表使用者之後可自行關掉，不會再被補回去。 */
  builtInSplitsVersion?: number;
  // 專案群組：'fixed' = 固定支出, 'daily' = 日常預算（預設 'daily'）
  projectGroups: { [project: string]: 'fixed' | 'daily' };
  /** @deprecated 共享帳戶不再折半；load／save 時剔除。 */
  isSplitEnabled?: boolean;
  healthCheckProjects?: string[];
  /** 專案頁長期時間軸要顯示的專案（未設定時用自動門檻） */
  timelineProjects?: string[];
}

export interface CustomAccountMapping {
  type: 'personal' | 'shared';
  category: '現金' | '銀行' | '信用卡' | '儲值卡' | '證券戶' | '其他';
}

export interface CustomAccountMappings {
  [accountName: string]: CustomAccountMapping;
}

export interface ExpenseSpike {
  category: string;
  currentSpent: number;
  avgSpent: number;
  ratio: number;
  difference: number;
  status: 'yellow' | 'red' | 'new';
  topTransactions: TransformedRecord[];
}
