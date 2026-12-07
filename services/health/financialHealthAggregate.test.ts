import {
  aggregateDateWindow,
  aggregateMonth,
  buildMonthlyAggregateCache,
  HEALTH_DEFAULT_CONFIG,
  resolveHealthMonthView,
} from './financialHealthAggregate';
import { getIncomeExpenseRows } from './financialHealthScope';
import type { RawRecord } from '../../types';

const base = {
  時間: '1200',
  子分類: '',
  幣別: 'TWD',
  '商家(公司)': '',
  備註: '',
};

function expense(date: string, amount: string, id: string): RawRecord {
  return {
    ...base,
    id,
    日期: date,
    分類: '餐飲',
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    金額: amount,
    專案: '正常開銷',
  } as RawRecord;
}

describe('aggregateDateWindow', () => {
  const config = HEALTH_DEFAULT_CONFIG;
  const records = [
    expense('2026/12/01', '1000', 'a'),
    expense('2026/12/07', '2000', 'b'),
    expense('2026/12/20', '5000', 'c'),
  ];
  const rows = getIncomeExpenseRows(records);

  it('sums only rows inside the date window', () => {
    const start = new Date(2026, 11, 1);
    const end = new Date(2026, 11, 7, 23, 59, 59, 999);
    const partial = aggregateDateWindow(rows, start, end, config);
    expect(partial.expense).toBe(3000);
    expect(partial.expenseCount).toBe(2);
  });

  it('does not return full-month cache values for an MTD window', () => {
    const cache = buildMonthlyAggregateCache(rows, config);
    const full = aggregateMonth(rows, new Date(2026, 11, 1), config, cache);
    expect(full.expense).toBe(8000);

    const start = new Date(2026, 11, 1);
    const end = new Date(2026, 11, 7, 23, 59, 59, 999);
    const mtd = aggregateDateWindow(rows, start, end, config);
    expect(mtd.expense).toBe(3000);
    expect(mtd.expense).not.toBe(full.expense);
  });
});

describe('resolveHealthMonthView', () => {
  const config = HEALTH_DEFAULT_CONFIG;
  const rows = getIncomeExpenseRows([
    expense('2026/12/01', '1000', 'a'),
    expense('2026/12/20', '5000', 'c'),
    expense('2027/01/05', '2000', 'd'),
  ]);

  it('returns null for future months', () => {
    const view = resolveHealthMonthView(rows, new Date(2027, 0, 1), config, {
      asOf: new Date(2026, 11, 8),
    });
    expect(view).toBeNull();
  });

  it('uses MTD window for open months', () => {
    const view = resolveHealthMonthView(rows, new Date(2026, 11, 1), config, {
      asOf: new Date(2026, 11, 8),
    });
    expect(view?.progress.state).toBe('open');
    expect(view?.aggregate.expense).toBe(1000);
  });
});
