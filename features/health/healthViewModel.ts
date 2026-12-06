import type { BudgetGlobalConfig, BudgetRule, CustomAccountMappings, RawRecord, TransformedRecord } from '../../types';
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS } from '../../config/constants';
import {
  applyHealthScope,
  buildHealthDashboard,
  getIncomeExpenseRows,
  monthEnd,
} from '../../services/health/financialHealthService';
import { buildAdvanceSummary, type AdvanceSummary } from '../../services/health/advanceService';
import { computeNetWorthGrowth, type NetWorthGrowth } from '../../services/ledger/netWorthService';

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
  customMappings?: CustomAccountMappings;
  /** 測試用；預設今天。 */
  today?: Date;
}

function scopeAccounts(ownership: HealthScopeInput['ownership']): readonly string[] | null {
  if (ownership === 'personal') return PERSONAL_ACCOUNTS;
  if (ownership === 'shared') return SHARED_ACCOUNTS;
  return null;
}

export function buildHealthScreenData(input: HealthScreenInput) {
  const preparedRows: TransformedRecord[] = input.isFocused
    ? getIncomeExpenseRows(input.records, { splitProjects: input.budgetConfig.splitProjects })
    : [];
  const today = input.today ?? new Date();
  const healthScope = {
    ownership: input.ownership,
    excludedAccounts: input.excludedAccounts,
    splitProjects: input.budgetConfig.splitProjects,
    preparedRows,
    asOf: today,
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

  const monthEndDate = monthEnd(input.targetMonth);
  const through = monthEndDate.getTime() > today.getTime() ? today : monthEndDate;
  const accountFilter = scopeAccounts(input.ownership);
  const advance: AdvanceSummary = input.isFocused
    ? buildAdvanceSummary(input.records, {
        through,
        accountFilter,
        excludedAccounts: input.excludedAccounts,
      })
    : buildAdvanceSummary([]);
  const netWorth: NetWorthGrowth | null = input.isFocused
    ? computeNetWorthGrowth(input.records, input.targetMonth, {
        accountFilter,
        excludedAccounts: input.excludedAccounts,
        customMappings: input.customMappings,
        today,
      })
    : null;

  return {
    dashboard,
    healthScope,
    preparedRows,
    scopedRows,
    accountScopedRows,
    advance,
    netWorth,
  };
}
