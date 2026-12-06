/**
 * 跨層型別 barrel。新增領域型別請放 `types/<domain>.ts` 再由此 re-export，
 * 讓既有 `import { … } from '…/types'` 維持可用。
 */
export type { RawRecord, TransformedRecord } from './records';
export type {
  AccountSummary,
  AccountsSummaryMap,
  CreditCardSettings,
  CreditCardSettingsMap,
  CustomAccountMapping,
  CustomAccountMappings,
} from './account';
export type { ChartData, TrendDataPoint } from './chart';
export type {
  BudgetCalculationResult,
  BudgetGlobalConfig,
  BudgetRule,
  BudgetStatus,
  FixedProjectStatus,
} from './budget';
export type { ExpenseSpike } from './ledger';
