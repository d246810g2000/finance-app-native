import type { FinancialGoal, FinancialGoalsState, GoalProgress } from './goalsTypes';

/** 驗證真實曆日（擋 20261399 等）。 */
export function isValidGoalDateYmd(ymd: string | null | undefined): boolean {
  if (!ymd || !/^\d{8}$/.test(ymd)) return false;
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function monthsBetween(asOf: Date, targetYmd: string): number | null {
  if (!isValidGoalDateYmd(targetYmd)) return null;
  const y = Number(targetYmd.slice(0, 4));
  const m = Number(targetYmd.slice(4, 6));
  const d = Number(targetYmd.slice(6, 8));
  // 截止＝目標日結束，避免當天凌晨就被判逾期
  const targetEnd = new Date(y, m - 1, d, 23, 59, 59, 999);
  const ms = targetEnd.getTime() - asOf.getTime();
  if (ms <= 0) return 0;
  return Math.max(1, Math.ceil(ms / (30 * 24 * 60 * 60 * 1000)));
}

export function computeGoalProgress(goal: FinancialGoal, asOf: Date = new Date()): GoalProgress {
  const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
  const progressPct = goal.targetAmount > 0
    ? Math.min(1, Math.max(0, goal.currentAmount / goal.targetAmount))
    : 0;
  const monthsLeft = goal.targetDateYmd && isValidGoalDateYmd(goal.targetDateYmd)
    ? monthsBetween(asOf, goal.targetDateYmd)
    : null;
  const overdue = monthsLeft === 0 && remaining > 0;
  const suggestedMonthly =
    monthsLeft !== null && monthsLeft > 0 ? Math.ceil(remaining / monthsLeft) : null;
  return { goal, remaining, progressPct, monthsLeft, suggestedMonthly, overdue };
}

export function listGoalProgress(
  state: FinancialGoalsState,
  asOf: Date = new Date(),
): GoalProgress[] {
  return state.goals
    .map((goal) => computeGoalProgress(goal, asOf))
    .sort((a, b) => {
      if (a.progressPct !== b.progressPct) return a.progressPct - b.progressPct;
      return a.goal.name.localeCompare(b.goal.name, 'zh-Hant');
    });
}

export function upsertGoal(
  state: FinancialGoalsState,
  goal: FinancialGoal,
): FinancialGoalsState {
  const idx = state.goals.findIndex((g) => g.id === goal.id);
  const next = [...state.goals];
  if (idx >= 0) next[idx] = goal;
  else next.push(goal);
  return { goals: next };
}

export function removeGoal(state: FinancialGoalsState, goalId: string): FinancialGoalsState {
  return { goals: state.goals.filter((g) => g.id !== goalId) };
}

export function createGoalId(): string {
  return `goal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
