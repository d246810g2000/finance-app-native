import type { BudgetGlobalConfig, BudgetRule, RawRecord } from '../../../types';
import type { RecordIndex } from '../../core/recordIndex';
import { calculateBudgetStatus } from '../../budget/budgetService';
import type { AssistantContext } from '../aiContextTypes';
import { round, round1 } from '../aiContextBuilders';

export function buildAssistantBudget(input: {
  records: RawRecord[];
  budgets?: BudgetRule[];
  budgetConfig: BudgetGlobalConfig;
  index: RecordIndex;
  today: Date;
  currentMonthKey: string;
}): AssistantContext['budget'] {
  if ((input.budgets?.length ?? 0) === 0) return null;
  try {
    const status = calculateBudgetStatus(
      input.records,
      input.budgets ?? [],
      input.today,
      input.budgetConfig,
      input.index,
    );
    return {
      month: input.currentMonthKey,
      totalDailyBudget: round(status.totalDailyBudget),
      totalDailySpent: round(status.totalDailySpent),
      totalDailyRemaining: round(status.totalDailyBudget - status.totalDailySpent),
      unbudgetedDailySpent: round(status.dailyUnbudgetedSpent),
      totalFixedSpent: round(status.totalFixedSpent),
      items: [...status.dailyStatuses]
        .sort((a, b) => b.percentage - a.percentage)
        .slice(0, 6)
        .map((item) => ({
          category: item.rule.category,
          limit: round(item.originalLimit ?? item.rule.monthlyLimit),
          spent: round(item.spent),
          remaining: round((item.originalLimit ?? item.rule.monthlyLimit) - item.spent),
          percentage: round1(item.percentage),
          status: item.status,
        })),
    };
  } catch {
    return null;
  }
}
