import type { BudgetStatus, RawRecord } from '../../types';
import {
  collectBudgetCategories,
  buildBudgetDailyRows,
  summarizeBudgetTotals,
} from './budgetViewModel';

function raw(overrides: Partial<RawRecord>): RawRecord {
  return {
    '日期': '20260701',
    '時間': '1200',
    '分類': '餐飲',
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

describe('budgetViewModel', () => {
  it('collectBudgetCategories skips SYSTEM and 代付', () => {
    const cats = collectBudgetCategories([
      raw({ '分類': '餐飲' }),
      raw({ '分類': '交通' }),
      raw({ '分類': 'SYSTEM' }),
      raw({ '分類': '代付' }),
      raw({ '分類': '餐飲', '收款(轉入)': '銀行', '付款(轉出)': '' }),
    ]);
    expect(cats).toEqual(['交通', '餐飲']);
  });

  it('buildBudgetDailyRows sorts and appends other', () => {
    const statuses = [
      {
        rule: { id: '1', category: 'A', monthlyLimit: 1000 },
        spent: 100,
      },
      {
        rule: { id: '2', category: 'B', monthlyLimit: 1000 },
        spent: 900,
      },
    ] as BudgetStatus[];

    const rows = buildBudgetDailyRows(statuses, 'spent_desc', 50);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({ kind: 'status' });
    if (rows[0].kind === 'status') expect(rows[0].status.spent).toBe(900);
    expect(rows[2]).toEqual({ kind: 'other', amount: 50 });
  });

  it('summarizeBudgetTotals', () => {
    expect(
      summarizeBudgetTotals({
        totalDailyBudget: 10000,
        totalFixedSpent: 3000,
        totalDailySpent: 2000,
      }),
    ).toEqual({ disposableDailyBudget: 7000, dailyRemaining: 5000 });
  });
});
