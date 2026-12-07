import {
  applyRecurringPrefs,
  estimateAnnualCost,
  filterActiveRecurring,
  summarizeRecurringManage,
} from './recurringManage';
import type { RecurringCharge } from './recurringCharges';
import type { TransformedRecord } from '../../types';

function charge(partial: Partial<RecurringCharge> & Pick<RecurringCharge, 'id' | 'source'>): RecurringCharge {
  return {
    merchant: 'Netflix',
    amount: 390,
    intervalDays: 30,
    occurrences: 4,
    lastDate: '2026/11/01',
    nextDate: '2026/12/01',
    category: '訂閱',
    recordIds: ['a', 'b'],
    unit: 'month',
    every: 1,
    ...partial,
  };
}

describe('recurringManage', () => {
  it('estimates annual cost from monthly cadence', () => {
    expect(estimateAnnualCost(charge({ id: '1', source: 'periodic' }))).toBe(390 * 12);
  });

  it('defaults periodic to confirmed and inferred to pending', () => {
    const managed = applyRecurringPrefs(
      [
        charge({ id: 'p', source: 'periodic' }),
        charge({ id: 'i', source: 'inferred', merchant: '咖啡' }),
      ],
      { byId: {} },
    );
    expect(managed.find((c) => c.id === 'p')?.status).toBe('confirmed');
    expect(managed.find((c) => c.id === 'i')?.status).toBe('pending');
  });

  it('applies prefs and filters ignored/stopped from active list', () => {
    const managed = applyRecurringPrefs(
      [charge({ id: 'p', source: 'periodic' }), charge({ id: 'x', source: 'inferred' })],
      {
        byId: {
          x: { status: 'ignored', updatedAt: '2026-12-01T00:00:00.000Z' },
        },
      },
    );
    expect(filterActiveRecurring(managed).map((c) => c.id)).toEqual(['p']);
    const summary = summarizeRecurringManage(managed);
    expect(summary.confirmedCount).toBe(1);
    expect(summary.ignoredCount).toBe(1);
    expect(summary.monthlyConfirmed).toBe(390);
  });

  it('flags amount changes over 15% using record history', () => {
    const rows: TransformedRecord[] = [
      {
        id: 'a',
        日期: '2026/10/01',
        記錄類型: '支出',
        金額: -390,
        主類別: '訂閱',
        子類別: '',
        專案: '',
        帳戶: '現金',
        商家: 'Netflix',
      } as TransformedRecord,
      {
        id: 'b',
        日期: '2026/11/01',
        記錄類型: '支出',
        金額: -450,
        主類別: '訂閱',
        子類別: '',
        專案: '',
        帳戶: '現金',
        商家: 'Netflix',
      } as TransformedRecord,
    ];
    const managed = applyRecurringPrefs(
      [charge({ id: 'n', source: 'inferred', amount: 450, recordIds: ['a', 'b'] })],
      { byId: {} },
      rows,
    );
    expect(managed[0].amountChanged).toBe(true);
    expect(managed[0].previousAmount).toBe(390);
  });

  it('estimates annual cost for quarter / year / week cadences', () => {
    expect(
      estimateAnnualCost(charge({ id: 'q', source: 'periodic', amount: 3000, unit: 'month', every: 3 })),
    ).toBe(12000);
    expect(
      estimateAnnualCost(charge({ id: 'y', source: 'periodic', amount: 12000, unit: 'year', every: 1 })),
    ).toBe(12000);
    expect(
      estimateAnnualCost(charge({ id: 'w', source: 'periodic', amount: 200, unit: 'week', every: 1 })),
    ).toBe(10400);
  });

  it('flags amount drops over 15% and ignores small changes', () => {
    const dropRows: TransformedRecord[] = [
      expenseRow('old', '2026/10/01', -1000),
      expenseRow('new', '2026/11/01', -800),
    ];
    const dropped = applyRecurringPrefs(
      [charge({ id: 'drop', source: 'inferred', amount: 800, recordIds: ['old', 'new'] })],
      { byId: {} },
      dropRows,
    );
    expect(dropped[0].amountChanged).toBe(true);
    expect(dropped[0].previousAmount).toBe(1000);

    const smallRows: TransformedRecord[] = [
      expenseRow('a', '2026/10/01', -400),
      expenseRow('b', '2026/11/01', -430),
    ];
    const small = applyRecurringPrefs(
      [charge({ id: 'small', source: 'inferred', amount: 430, recordIds: ['a', 'b'] })],
      { byId: {} },
      smallRows,
    );
    expect(small[0].amountChanged).toBe(false);
    expect(small[0].previousAmount).toBe(400);
  });

  it('keeps prefs by stable charge.id even when recordIds change after re-import', () => {
    const prefs = {
      byId: {
        'inferred:Netflix::390': {
          status: 'ignored' as const,
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      },
    };
    const afterReimport = applyRecurringPrefs(
      [
        charge({
          id: 'inferred:Netflix::390',
          source: 'inferred',
          // 重新匯入後交易 id 全換，但 charge.id 仍由商家＋金額中位決定
          recordIds: ['new-1', 'new-2', 'new-3'],
        }),
      ],
      prefs,
    );
    expect(afterReimport[0].status).toBe('ignored');
    expect(filterActiveRecurring(afterReimport)).toHaveLength(0);
  });

  it('loses prefs when inferred median amount changes the charge.id', () => {
    const prefs = {
      byId: {
        'inferred:Netflix::390': {
          status: 'confirmed' as const,
          updatedAt: '2026-12-01T00:00:00.000Z',
        },
      },
    };
    const managed = applyRecurringPrefs(
      [charge({ id: 'inferred:Netflix::450', source: 'inferred', amount: 450 })],
      prefs,
    );
    // id 變了 → 回到預設 pending；這是已知限制，文件化於測試
    expect(managed[0].status).toBe('pending');
  });
});

function expenseRow(id: string, date: string, amount: number): TransformedRecord {
  return {
    id,
    日期: date,
    記錄類型: '支出',
    金額: amount,
    主類別: '訂閱',
    子類別: '',
    專案: '',
    帳戶: '現金',
    商家: 'Netflix',
  } as TransformedRecord;
}
