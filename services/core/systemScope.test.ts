import { isSystemRecord } from './attribution';
import { buildRecordIndex } from './recordIndex';
import {
  filterAndSortRecords,
  initializeAccountData,
  updateAccountBalancesAndSnapshots,
} from '../ledger/aggregationService';
import { transformRecord } from '../records/recordTransform';
import { calculateBudgetStatus } from '../budget/budgetService';
import { computeProjectLifecycles } from '../project/projectLifecycle';
import { buildProjectList } from '../../features/project/projectViewModel';
import type { BudgetGlobalConfig, BudgetRule, RawRecord } from '../../types';

function raw(overrides: Partial<RawRecord>): RawRecord {
  return {
    id: '1',
    '日期': '20260701',
    '時間': '1200',
    '分類': '餐飲食品',
    '子分類': '',
    '幣別': 'TWD',
    '金額': '100',
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    '商家(公司)': '',
    '備註': '',
    '專案': '正常開銷',
    ...overrides,
  } as RawRecord;
}

const budgetConfig: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '住家支出'],
  splitProjects: [],
  projectGroups: { 住家支出: 'fixed' },
};

const budgets: BudgetRule[] = [
  { id: '1', category: '餐飲食品', monthlyLimit: 10000 },
];

describe('SYSTEM scope across finance surfaces', () => {
  const system = raw({
    id: 'sys',
    '分類': 'SYSTEM',
    '子分類': 'INIT_AMOUNT',
    '金額': '50000',
    '付款(轉出)': '',
    '收款(轉入)': '現金',
    '專案': '',
  });
  const expense = raw({ id: 'exp', '金額': '300' });

  it('keeps SYSTEM in raw storage shape but drops from ledger filter / transform', () => {
    expect(isSystemRecord(system)).toBe(true);
    expect(isSystemRecord(expense)).toBe(false);

    const filtered = filterAndSortRecords(
      [system, expense],
      new Date(2026, 6, 1),
      new Date(2026, 6, 31),
    );
    expect(filtered.map((r) => r.id)).toEqual(['exp']);
    expect(transformRecord(system)).toBeNull();
    expect(transformRecord(expense)).not.toBeNull();
  });

  it('does not let SYSTEM inflate asset balances on the ledger path', () => {
    const rows = [system, expense];
    const index = buildRecordIndex(rows);
    const { accountRunningBalances } = initializeAccountData(rows);
    const ledgerRows = filterAndSortRecords(rows, null, new Date(2026, 6, 31), index);
    updateAccountBalancesAndSnapshots(ledgerRows, accountRunningBalances);
    // 只有 300 支出；SYSTEM 5 萬不得進餘額
    expect(accountRunningBalances['現金']).toBe(-300);
  });

  it('excludes SYSTEM from budget and project aggregates', () => {
    const rows = [
      system,
      expense,
      raw({
        id: 'home',
        '日期': '20260710',
        '分類': '居家生活',
        '專案': '住家支出',
        '金額': '1200',
        '付款(轉出)': '現金',
      }),
    ];
    const index = buildRecordIndex(rows);
    const budget = calculateBudgetStatus(
      rows,
      budgets,
      new Date(2026, 6, 1),
      budgetConfig,
      index,
    );
    expect(budget.totalDailySpent).toBe(300);
    expect(budget.totalSpent).toBe(1500);

    const lifecycles = computeProjectLifecycles(rows, true);
    expect(lifecycles.find((l) => l.name === '正常開銷')?.totalExpense).toBe(300);
    expect(lifecycles.every((l) => l.name !== 'SYSTEM')).toBe(true);

    const projects = buildProjectList({
      records: rows,
      recordIndex: index,
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
      globalExcludeTravel: false,
      sortKey: 'expense_desc',
    });
    expect(projects.map((p) => p.name).sort()).toEqual(['住家支出', '正常開銷']);
    expect(projects.find((p) => p.name === '正常開銷')?.totalExpense).toBe(300);
  });
});
