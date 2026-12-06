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
});
