import { buildHistoricalPeriods } from '../features/dashboard/assetViewModel';
import { RawRecord } from '../types';

const record = (overrides: Partial<RawRecord>): RawRecord => ({
  id: 'tx',
  '日期': '20260701',
  '分類': '餐飲',
  '金額': '1000',
  '幣別': 'TWD',
  '付款(轉出)': '現金',
  ...overrides,
});

describe('asset historical periods view model', () => {
  it('returns an empty list when the sheet is closed', () => {
    expect(buildHistoricalPeriods({
      records: [record({})],
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
      durationInDays: 31,
      enabled: false,
    })).toEqual([]);
  });

  it('summarizes one expense period and carries the running balance backwards', () => {
    const periods = buildHistoricalPeriods({
      records: [record({})],
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
      durationInDays: 31,
      enabled: true,
      endBalance: 900,
    });

    expect(periods).toHaveLength(12);
    expect(periods[0]).toMatchObject({
      monthLabel: '本期',
      shortLabel: '7/1',
      income: 0,
      expense: 1000,
      net: -1000,
      endBalance: 900,
      cashNet: -1000,
      index: 0,
    });
  });

  it('excludes special records and keeps shared-account expenses at full amount', () => {
    const periods = buildHistoricalPeriods({
      records: [
        record({ id: 'special', '分類': '代付', '金額': '500' }),
        record({ id: 'shared', '付款(轉出)': '共享樂天帳戶' }),
      ],
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
      durationInDays: 31,
      enabled: true,
    });

    expect(periods[0].expense).toBe(1000);
  });

  it('drops opening balances and halves split-project income and expense', () => {
    const periods = buildHistoricalPeriods({
      records: [
        record({
          id: 'opening',
          '分類': '一般收入',
          '子分類': '初始設定',
          '付款(轉出)': '',
          '收款(轉入)': '富邦銀行',
          '金額': '100000',
        }),
        record({
          id: 'income',
          '分類': '小伊轉帳',
          '子分類': '轉帳',
          '付款(轉出)': '',
          '收款(轉入)': '共享樂天帳戶',
          '金額': '10000',
          '專案': '共同開銷',
        }),
        record({
          id: 'expense',
          '付款(轉出)': '共享樂天帳戶',
          '金額': '2000',
          '專案': '共同開銷',
        }),
      ],
      startDate: new Date(2026, 6, 1),
      endDate: new Date(2026, 6, 31),
      durationInDays: 31,
      enabled: true,
      splitProjects: ['共同開銷'],
    });

    expect(periods[0].income).toBe(5000);
    expect(periods[0].expense).toBe(1000);
    // 實際餘額變化不折半：10000 進、2000 出；預估卡必須用這個口徑才跟資產總額一致。
    expect(periods[0].cashNet).toBe(8000);
  });
});
