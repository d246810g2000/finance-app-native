/**
 * 財務健檢：分數、儲蓄／趨勢、規則、行為、月報（無 LLM）。
 * 型別／口徑／聚合／Sankey／分數／規則 見同名前綴模組；本檔 re-export 以相容既有 import。
 */
import { RawRecord } from '../../types';
import {
  detectRecurringChargesFromRows,
  getUpcomingPayments,
  type RecurringCharge,
} from './recurringCharges';
import { getIncomeExpenseRows } from './financialHealthScope';
import { isExpense } from './financialHealthHelpers';
import type { HealthScopeOptions } from './financialHealthTypes';

export type {
  Achievement,
  BehaviorStats,
  CashFlowSplitMonth,
  CashflowMonth,
  CashflowSankey,
  CashflowSankeyColorKey,
  CashflowSankeyLink,
  CashflowSankeyNode,
  CashflowSankeySlice,
  CategoryShare,
  CategoryTrendPoint,
  HealthInsight,
  HealthOwnership,
  HealthScopeOptions,
  HealthScoreBreakdown,
  HealthScoreResult,
  InsightComparisonMode,
  InsightKind,
  MonthlyAggregate,
  MonthlyKpi,
  MonthlyReport,
  SavingsAnalysis,
  SavingsMonth,
} from './financialHealthTypes';
export { HEALTH_SCORE_WEIGHTS } from './financialHealthTypes';
export { rankInsights, insightDedupeKey } from './insightRanking';
export { detectOutlierTransactions, isExcludedOutlierProject } from './outlierTxnService';
export {
  applyRecurringPrefs,
  estimateAnnualCost,
  filterActiveRecurring,
  summarizeRecurringManage,
  RECURRING_STATUS_LABEL,
} from './recurringManage';
export type { ManagedRecurringCharge, RecurringManageSummary } from './recurringManage';
export type { RecurringManageStatus, RecurringPrefs } from './recurringPrefsService';
export type { RecurringCharge, UpcomingPayment } from './recurringCharges';
export {
  applyHealthScope,
  filterRawRecordsByHealthOwnership,
  getIncomeExpenseRows,
  inferHealthScopeLabel,
  matchesHealthOwnership,
  rawRecordAccount,
} from './financialHealthScope';
export {
  toMonthKey,
  monthStart,
  monthEnd,
  shiftMonth,
} from './financialHealthHelpers';
export {
  aggregateDateWindow,
  aggregateMonth,
  buildMonthlyAggregateCache,
} from './financialHealthAggregate';
export type { MonthProgress, MonthState } from './monthProgress';
export {
  alignedElapsedWindow,
  comparisonElapsedDays,
  daysInMonth,
  endOfDay,
  monthAnalysisWindow,
  monthProgress,
} from './monthProgress';
export {
  computeCashFlowSplitMonth,
  computeCashflowMonth,
  computeCashflowSankey,
  computeCashflowSankeyLanes,
  computeCashflowYear,
  computeExpenseStructure,
} from './financialHealthSankey';
export {
  isHousingBurdenExpense,
  computeHealthScore,
  computeSavingsAnalysis,
  computeCategoryTrend,
  computeTopCategoryByMonth,
  listMainCategories,
} from './financialHealthScore';
export { evaluateHealthRules } from './financialHealthRules';
export { computeBehaviorStats } from './financialHealthBehavior';
export {
  buildMonthlyReport,
  evaluateAchievements,
  buildHealthDashboard,
} from './financialHealthDashboard';

export function detectRecurringCharges(records: RawRecord[], scope?: HealthScopeOptions): RecurringCharge[] {
  const rows = getIncomeExpenseRows(records, scope).filter(isExpense);
  return detectRecurringChargesFromRows(records, rows);
}

export { getUpcomingPayments };
