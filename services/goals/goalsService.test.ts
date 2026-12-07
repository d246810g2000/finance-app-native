import {
  computeGoalProgress,
  createGoalId,
  isValidGoalDateYmd,
  listGoalProgress,
  removeGoal,
  upsertGoal,
} from './goalsService';
import type { FinancialGoal } from './goalsTypes';
import {
  buildCashflowForecast,
  deriveVariableExpenseAverage,
} from './cashflowForecast';

function goal(partial: Partial<FinancialGoal> & Pick<FinancialGoal, 'name' | 'targetAmount'>): FinancialGoal {
  return {
    id: partial.id ?? 'g1',
    kind: partial.kind ?? 'emergency',
    name: partial.name,
    targetAmount: partial.targetAmount,
    targetDateYmd: partial.targetDateYmd ?? null,
    currentAmount: partial.currentAmount ?? 0,
    createdAt: partial.createdAt ?? '2026-01-01T00:00:00.000Z',
    updatedAt: partial.updatedAt ?? '2026-01-01T00:00:00.000Z',
  };
}

describe('goalsService', () => {
  it('computes progress and suggested monthly savings', () => {
    const asOf = new Date(2026, 0, 1); // Jan 1
    const progress = computeGoalProgress(
      goal({
        targetAmount: 120_000,
        currentAmount: 60_000,
        targetDateYmd: '20260701', // 6 months
      }),
      asOf,
    );
    expect(progress.remaining).toBe(60_000);
    expect(progress.progressPct).toBeCloseTo(0.5);
    expect(progress.monthsLeft).toBeGreaterThanOrEqual(5);
    expect(progress.suggestedMonthly).toBeGreaterThan(0);
  });

  it('marks overdue goals and rejects invalid calendar dates', () => {
    const asOf = new Date(2026, 6, 1);
    const overdue = computeGoalProgress(
      goal({ targetAmount: 10_000, currentAmount: 1_000, targetDateYmd: '20260101' }),
      asOf,
    );
    expect(overdue.monthsLeft).toBe(0);
    expect(overdue.overdue).toBe(true);

    expect(isValidGoalDateYmd('20261399')).toBe(false);
    expect(isValidGoalDateYmd('20260230')).toBe(false);
    expect(isValidGoalDateYmd('20260228')).toBe(true);
  });

  it('does not mark overdue on the morning of the target day', () => {
    const morning = new Date(2026, 5, 30, 8, 0, 0);
    const progress = computeGoalProgress(
      goal({ targetAmount: 10_000, currentAmount: 1_000, targetDateYmd: '20260630' }),
      morning,
    );
    expect(progress.overdue).toBeFalsy();
    expect(progress.monthsLeft).toBeGreaterThanOrEqual(1);
  });

  it('upserts and removes goals', () => {
    const g = goal({ id: 'a', name: '旅遊', targetAmount: 50_000 });
    const state = upsertGoal({ goals: [] }, g);
    expect(state.goals).toHaveLength(1);
    const updated = upsertGoal(state, { ...g, currentAmount: 10_000 });
    expect(updated.goals[0].currentAmount).toBe(10_000);
    expect(removeGoal(updated, 'a').goals).toHaveLength(0);
  });

  it('lists incomplete goals first', () => {
    const list = listGoalProgress({
      goals: [
        goal({ id: 'done', name: '完成', targetAmount: 10, currentAmount: 10 }),
        goal({ id: 'todo', name: '未完', targetAmount: 100, currentAmount: 10 }),
      ],
    });
    expect(list[0].goal.id).toBe('todo');
  });

  it('createGoalId is unique-ish', () => {
    expect(createGoalId()).not.toEqual(createGoalId());
  });
});

describe('cashflowForecast', () => {
  it('projects six months with fixed + variable', () => {
    const forecast = buildCashflowForecast({
      startingBalance: 100_000,
      asOf: new Date(2026, 0, 15),
      months: 6,
      avgMonthlyIncome: 80_000,
      avgMonthlyVariableExpense: 40_000,
      confirmedFixedMonthly: 10_000,
      sampleMonths: 6,
    });
    expect(forecast.months).toHaveLength(6);
    expect(forecast.months[0].label).toBe('2026-02');
    expect(forecast.months[0].projectedExpense).toBe(50_000);
    expect(forecast.months[0].net).toBe(30_000);
    expect(forecast.months[0].endBalance).toBe(130_000);
    expect(forecast.months[5].endBalance).toBe(100_000 + 30_000 * 6);
  });

  it('derives variable expense without double-counting fixed', () => {
    expect(deriveVariableExpenseAverage(50_000, 12_000)).toBe(38_000);
    expect(deriveVariableExpenseAverage(10_000, 12_000)).toBe(0);
  });
});
