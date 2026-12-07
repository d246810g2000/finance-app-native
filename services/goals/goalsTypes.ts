export type FinancialGoalKind =
  | 'emergency'
  | 'travel'
  | 'annual_savings'
  | 'purchase'
  | 'investment'
  | 'custom';

export type FinancialGoal = {
  id: string;
  kind: FinancialGoalKind;
  name: string;
  targetAmount: number;
  /** YYYYMMDD；可空 */
  targetDateYmd: string | null;
  /** 使用者維護的已累積金額（不自動從帳戶扣配） */
  currentAmount: number;
  createdAt: string;
  updatedAt: string;
};

export type FinancialGoalsState = {
  goals: FinancialGoal[];
};

export type GoalProgress = {
  goal: FinancialGoal;
  remaining: number;
  progressPct: number;
  monthsLeft: number | null;
  suggestedMonthly: number | null;
  /** 目標日已過且尚未達標 */
  overdue?: boolean;
};

export const GOAL_KIND_LABEL: Record<FinancialGoalKind, string> = {
  emergency: '緊急預備金',
  travel: '旅遊基金',
  annual_savings: '年度存款',
  purchase: '大額購買',
  investment: '投資目標',
  custom: '自訂目標',
};
