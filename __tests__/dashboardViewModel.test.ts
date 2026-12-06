import {
  buildAccountTableData,
  buildDashboardAggregation,
  buildKpiRecords,
} from '../features/dashboard/dashboardViewModel';
import type { AccountsSummaryMap, RawRecord } from '../types';

const base = {
  '時間': '1200',
  '幣別': 'TWD',
  '商家(公司)': '',
  '備註': '',
  '專案': '正常開銷',
};

function raw(overrides: Partial<RawRecord>): RawRecord {
  return {
    ...base,
    '日期': '20260701',
    '分類': '餐飲',
    '子分類': '晚餐',
    '付款(轉出)': '',
    '收款(轉入)': '',
    '金額': '1000',
    ...overrides,
  } as RawRecord;
}

describe('dashboardViewModel', () => {
  it('buildDashboardAggregation returns empty for no records', () => {
    const result = buildDashboardAggregation({
      records: [],
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
      accountFilter: null,
      excludedAccounts: [],
    });
    expect(result.periodSummary.totalIncome).toBe(0);
    expect(result.dailyTrend).toEqual([]);
  });

  it('buildAccountTableData groups non-zero balances by asset class', () => {
    const summary: AccountsSummaryMap = {
      現金: { income: 0, expenditure: 0, balance: 1000, category: '現金' },
      富邦銀行: { income: 0, expenditure: 0, balance: 5000, category: '銀行' },
      空帳戶: { income: 0, expenditure: 0, balance: 0, category: '現金' },
    };
    const data = buildAccountTableData(summary, new Set());
    expect(data.hasAnyAccounts).toBe(true);
    expect(data.totalAbsoluteSum).toBe(6000);
    const cashLike = data.groups.flatMap((g) => g.accounts.map((a) => a.name));
    expect(cashLike).toContain('現金');
    expect(cashLike).toContain('富邦銀行');
    expect(cashLike).not.toContain('空帳戶');
  });

  it('keeps accounts with an unmapped category in the table and totals', () => {
    const summary: AccountsSummaryMap = {
      代付: { income: 0, expenditure: 0, balance: 30000, category: '未分類' },
      富邦銀行: { income: 0, expenditure: 0, balance: 100000, category: '銀行' },
    };
    const data = buildAccountTableData(summary, new Set());
    const names = data.groups.flatMap((g) => g.accounts.map((a) => a.name));
    expect(names).toContain('代付');
    expect(data.totalAbsoluteSum).toBe(130000);
    expect(data.groups.reduce((sum, g) => sum + g.totalBalance, 0)).toBe(130000);
  });

  it('buildKpiRecords applies the same scope as the KPI cards', () => {
    const records: RawRecord[] = [
      raw({
        id: 'salary',
        '分類': '一般收入',
        '子分類': '公司薪資',
        '收款(轉入)': '富邦銀行',
        '金額': '100000',
      }),
      raw({
        id: 'household',
        '分類': '小伊轉帳',
        '子分類': '轉帳',
        '收款(轉入)': '共享樂天帳戶',
        '金額': '20000',
        '專案': '共同開銷',
      }),
      raw({
        id: 'reimbursement',
        '分類': '代付',
        '子分類': '代付',
        '收款(轉入)': '將來銀行',
        '金額': '3000',
        '專案': '',
      }),
      raw({
        id: 'shared-expense',
        '付款(轉出)': '共享樂天帳戶',
        '金額': '20000',
        '專案': '共同開銷',
      }),
      raw({
        id: 'paid-on-behalf',
        '分類': '其他',
        '子分類': '代付',
        '付款(轉出)': '玉山 Unicard',
        '金額': '3000',
        '專案': '',
      }),
      raw({ id: 'personal-expense', '付款(轉出)': '富邦銀行', '金額': '5000' }),
    ];

    const common = {
      records,
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
      accountFilter: ['富邦銀行', '共享樂天帳戶', '將來銀行', '玉山 Unicard'],
      excludedAccounts: [],
      splitProjects: ['共同開銷'],
    };

    const income = buildKpiRecords({ ...common, kind: 'income' });
    const expense = buildKpiRecords({ ...common, kind: 'expense' });

    expect(income.reduce((sum, row) => sum + row['金額'], 0)).toBe(110000);
    expect(expense.reduce((sum, row) => sum + row['金額'], 0)).toBe(-15000);
  });
});
