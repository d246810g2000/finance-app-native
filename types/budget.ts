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

export interface FixedProjectStatus {
  project: string;
  spent: number;
}

export interface BudgetCalculationResult {
  dailyStatuses: BudgetStatus[];
  dailyUnbudgetedSpent: number;
  totalDailyBudget: number;
  totalDailySpent: number;
  fixedProjectStatuses: FixedProjectStatus[];
  totalFixedSpent: number;
  totalFixedBudget: number;
  nextFixedExpense?: {
    name: string;
    amount: number;
    date: string; // MM/DD
  };
  totalSpent: number;
}

export interface BudgetGlobalConfig {
  includedProjects: string[];
  splitProjects: string[];
  /** 內建分帳已套用到第幾版。有值代表使用者之後可自行關掉，不會再被補回去。 */
  builtInSplitsVersion?: number;
  /** 專案群組：'fixed' = 固定支出, 'daily' = 日常預算（預設 'daily'） */
  projectGroups: { [project: string]: 'fixed' | 'daily' };
  /** @deprecated 共享帳戶不再折半；load／save 時剔除。 */
  isSplitEnabled?: boolean;
  healthCheckProjects?: string[];
  /** 專案頁長期時間軸要顯示的專案（未設定時用自動門檻） */
  timelineProjects?: string[];
}
