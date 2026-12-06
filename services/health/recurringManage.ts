/**
 * 固定支出管理：把 prefs 合併到偵測結果，並計算年化／金額變動。
 */
import type { TransformedRecord } from '../../types';
import { expenseAbs, isExpense, recordDate } from './financialHealthHelpers';
import type { RecurringCharge, RecurringSource } from './recurringCharges';
import type { RecurringChargePref, RecurringManageStatus, RecurringPrefs } from './recurringPrefsService';

export type ManagedRecurringCharge = RecurringCharge & {
  status: RecurringManageStatus;
  annualCost: number;
  monthlyEquivalent: number;
  amountChanged: boolean;
  previousAmount: number | null;
};

export type RecurringManageSummary = {
  monthlyConfirmed: number;
  annualConfirmed: number;
  monthlyPending: number;
  confirmedCount: number;
  pendingCount: number;
  ignoredCount: number;
  stoppedCount: number;
};

function defaultStatus(source: RecurringSource): RecurringManageStatus {
  return source === 'periodic' ? 'confirmed' : 'pending';
}

/** 依週期推估年化成本（確定性近似，非現金流預測）。 */
export function estimateAnnualCost(charge: Pick<RecurringCharge, 'amount' | 'intervalDays' | 'unit' | 'every'>): number {
  const amount = Math.abs(charge.amount);
  if (!(amount > 0)) return 0;
  if (charge.unit && charge.every && charge.every > 0) {
    if (charge.unit === 'year') return amount / charge.every;
    if (charge.unit === 'month') return (amount * 12) / charge.every;
    if (charge.unit === 'week') return (amount * 52) / charge.every;
    if (charge.unit === 'day') return (amount * 365) / charge.every;
  }
  const days = Math.max(1, charge.intervalDays || 30);
  return (amount * 365) / days;
}

export function estimateMonthlyEquivalent(annualCost: number): number {
  return annualCost / 12;
}

function resolvePreviousAmount(
  charge: RecurringCharge,
  rowsById: Map<string, TransformedRecord>,
): { previousAmount: number | null; amountChanged: boolean } {
  const dated = charge.recordIds
    .map((id) => rowsById.get(id))
    .filter((row): row is TransformedRecord => Boolean(row && isExpense(row)))
    .map((row) => ({ amount: expenseAbs(row), time: recordDate(row).getTime() }))
    .filter((item) => Number.isFinite(item.time))
    .sort((a, b) => b.time - a.time);

  if (dated.length < 2) return { previousAmount: null, amountChanged: false };
  const latest = dated[0].amount;
  const previous = dated[1].amount;
  if (!(previous > 0)) return { previousAmount: previous, amountChanged: false };
  const changed = Math.abs(latest - previous) / previous >= 0.15;
  return { previousAmount: previous, amountChanged: changed };
}

export function applyRecurringPrefs(
  charges: RecurringCharge[],
  prefs: RecurringPrefs,
  expenseRows: TransformedRecord[] = [],
): ManagedRecurringCharge[] {
  const rowsById = new Map<string, TransformedRecord>();
  for (const row of expenseRows) {
    const id = String(row.id || '').trim();
    if (id) rowsById.set(id, row);
  }

  return charges.map((charge) => {
    const pref: RecurringChargePref | undefined = prefs.byId[charge.id];
    const status = pref?.status ?? defaultStatus(charge.source);
    const annualCost = Math.round(estimateAnnualCost(charge));
    const { previousAmount, amountChanged } = resolvePreviousAmount(charge, rowsById);
    return {
      ...charge,
      status,
      annualCost,
      monthlyEquivalent: Math.round(estimateMonthlyEquivalent(annualCost)),
      amountChanged,
      previousAmount,
    };
  });
}

export function isActiveRecurringStatus(status: RecurringManageStatus): boolean {
  return status === 'confirmed' || status === 'pending';
}

export function filterActiveRecurring(charges: ManagedRecurringCharge[]): ManagedRecurringCharge[] {
  return charges.filter((c) => isActiveRecurringStatus(c.status));
}

export function summarizeRecurringManage(charges: ManagedRecurringCharge[]): RecurringManageSummary {
  let monthlyConfirmed = 0;
  let annualConfirmed = 0;
  let monthlyPending = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let ignoredCount = 0;
  let stoppedCount = 0;

  for (const charge of charges) {
    if (charge.status === 'confirmed') {
      confirmedCount += 1;
      monthlyConfirmed += charge.monthlyEquivalent;
      annualConfirmed += charge.annualCost;
    } else if (charge.status === 'pending') {
      pendingCount += 1;
      monthlyPending += charge.monthlyEquivalent;
    } else if (charge.status === 'ignored') {
      ignoredCount += 1;
    } else if (charge.status === 'stopped') {
      stoppedCount += 1;
    }
  }

  return {
    monthlyConfirmed: Math.round(monthlyConfirmed),
    annualConfirmed: Math.round(annualConfirmed),
    monthlyPending: Math.round(monthlyPending),
    confirmedCount,
    pendingCount,
    ignoredCount,
    stoppedCount,
  };
}

export function groupManagedRecurring(charges: ManagedRecurringCharge[]): Record<RecurringManageStatus, ManagedRecurringCharge[]> {
  const groups: Record<RecurringManageStatus, ManagedRecurringCharge[]> = {
    confirmed: [],
    pending: [],
    ignored: [],
    stopped: [],
  };
  for (const charge of charges) {
    groups[charge.status].push(charge);
  }
  for (const key of Object.keys(groups) as RecurringManageStatus[]) {
    groups[key].sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent);
  }
  return groups;
}

export const RECURRING_STATUS_LABEL: Record<RecurringManageStatus, string> = {
  confirmed: '已確認',
  pending: '待確認',
  ignored: '已忽略',
  stopped: '已停止',
};
