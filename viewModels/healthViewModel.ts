import type { BudgetGlobalConfig, BudgetRule, RawRecord, TransformedRecord } from '../types';
import {
  applyHealthScope,
  buildHealthDashboard,
  getIncomeExpenseRows,
} from '../services/financialHealthService';

export type HealthDashboard = ReturnType<typeof buildHealthDashboard>;

export interface HealthScopeInput {
  ownership: 'all' | 'personal' | 'shared';
  excludedAccounts?: string[];
}

export interface HealthScreenInput extends HealthScopeInput {
  records: RawRecord[];
  targetMonth: Date;
  budgetConfig: BudgetGlobalConfig;
  budgets: BudgetRule[];
  isFocused: boolean;
  previousDashboard?: ReturnType<typeof buildHealthDashboard> | null;
}

export function buildHealthScreenData(input: HealthScreenInput) {
  const preparedRows: TransformedRecord[] = input.isFocused
    ? getIncomeExpenseRows(input.records, { splitProjects: input.budgetConfig.splitProjects })
    : [];
  const healthScope = {
    ownership: input.ownership,
    excludedAccounts: input.excludedAccounts,
    splitProjects: input.budgetConfig.splitProjects,
    preparedRows,
  };
  const scopedRows = input.isFocused
    ? applyHealthScope(preparedRows, { ...healthScope, preparedRows: undefined })
    : [];
  const accountScopedRows = input.isFocused
    ? applyHealthScope(preparedRows, {
        ownership: input.ownership,
        excludedAccounts: input.excludedAccounts,
        splitProjects: input.budgetConfig.splitProjects,
      })
    : [];
  const dashboard = input.isFocused
    ? buildHealthDashboard(
        input.records,
        input.targetMonth,
        input.budgetConfig,
        input.budgets,
        healthScope,
      )
    : input.previousDashboard ??
      buildHealthDashboard([], input.targetMonth, input.budgetConfig, input.budgets, healthScope);

  return { dashboard, healthScope, preparedRows, scopedRows, accountScopedRows };
}
