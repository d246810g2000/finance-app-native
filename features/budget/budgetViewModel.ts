import type { BudgetStatus, RawRecord } from '../../types';
import type { DailyRow } from './components/budgetListTypes';
import { sortBudgetStatuses, type BudgetSortKey } from './components/budgetSort';

/** 預算設定 Modal 用：可選支出分類（排除 SYSTEM／代付） */
export function collectBudgetCategories(records: RawRecord[]): string[] {
  const cats = new Set<string>();
  records.forEach((r) => {
    if (
      r['付款(轉出)'] &&
      !r['收款(轉入)'] &&
      r['分類'] &&
      r['分類'] !== 'SYSTEM' &&
      r['分類'] !== '代付'
    ) {
      cats.add(r['分類']);
    }
  });
  return Array.from(cats).sort();
}

export function buildBudgetDailyRows(
  dailyStatuses: BudgetStatus[],
  sortKey: BudgetSortKey,
  dailyUnbudgetedSpent: number,
): DailyRow[] {
  const sorted = sortBudgetStatuses(dailyStatuses, sortKey);
  const rows: DailyRow[] = sorted.map((status) => ({ kind: 'status', status }));
  if (dailyUnbudgetedSpent > 0) {
    rows.push({ kind: 'other', amount: dailyUnbudgetedSpent });
  }
  return rows;
}

export function summarizeBudgetTotals(input: {
  totalDailyBudget: number;
  totalFixedSpent: number;
  totalDailySpent: number;
}): {
  disposableDailyBudget: number;
  dailyRemaining: number;
} {
  const disposableDailyBudget = input.totalDailyBudget - input.totalFixedSpent;
  return {
    disposableDailyBudget,
    dailyRemaining: disposableDailyBudget - input.totalDailySpent,
  };
}
