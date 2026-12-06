import { computeNetWorthAsOf, computeNetWorthGrowth } from '../services/ledger/netWorthService';
import type { RawRecord } from '../types';

const base = {
  '時間': '1200',
  '子分類': '',
  '幣別': 'TWD',
  '商家(公司)': '',
  '備註': '',
  '專案': '',
};

function income(date: string, amount: string, account = '富邦銀行'): RawRecord {
  return {
    ...base,
    id: `in-${date}-${amount}`,
    '日期': date,
    '分類': '一般收入',
    '子分類': '公司薪資',
    '收款(轉入)': account,
    '付款(轉出)': '',
    '金額': amount,
  } as RawRecord;
}

function expense(date: string, amount: string, account = '富邦銀行'): RawRecord {
  return {
    ...base,
    id: `ex-${date}-${amount}`,
    '日期': date,
    '分類': '餐飲',
    '子分類': '晚餐',
    '收款(轉入)': '',
    '付款(轉出)': account,
    '金額': amount,
  } as RawRecord;
}

describe('netWorthService', () => {
  const records = [
    income('20260601', '100000'),
    expense('20260610', '30000'),
    income('20260701', '50000'),
    expense('20260705', '10000', '台新 GoGo 卡'),
  ];

  it('separates assets and liabilities at a point in time', () => {
    const snapshot = computeNetWorthAsOf(records, new Date(2026, 6, 31));
    expect(snapshot.assets).toBe(120000);
    expect(snapshot.liabilities).toBe(-10000);
    expect(snapshot.netWorth).toBe(110000);
    expect(snapshot.asOf).toBe('2026-07-31');
  });

  it('computes month growth against the day before the month starts', () => {
    const growth = computeNetWorthGrowth(records, new Date(2026, 6, 15), {
      today: new Date(2026, 7, 15),
    });
    expect(growth.start.netWorth).toBe(70000);
    expect(growth.end.netWorth).toBe(110000);
    expect(growth.change).toBe(40000);
    expect(growth.rate).toBeCloseTo(57.14, 1);
    expect(growth.isPartial).toBe(false);
  });

  it('caps an ongoing month at today and marks it partial', () => {
    const growth = computeNetWorthGrowth(records, new Date(2026, 6, 15), {
      today: new Date(2026, 6, 2),
    });
    expect(growth.end.netWorth).toBe(120000);
    expect(growth.isPartial).toBe(true);
  });

  it('honours excluded accounts and account scope', () => {
    const growth = computeNetWorthGrowth(records, new Date(2026, 6, 15), {
      today: new Date(2026, 7, 15),
      excludedAccounts: ['台新 GoGo 卡'],
    });
    expect(growth.end.netWorth).toBe(120000);
    expect(growth.change).toBe(50000);

    const sharedOnly = computeNetWorthAsOf(records, new Date(2026, 6, 31), {
      accountFilter: ['共享樂天帳戶'],
    });
    expect(sharedOnly.netWorth).toBe(0);
  });
});
