import { filterRecordsForForecast, recordTouchesForecastScope } from './forecastScope';
import type { RawRecord } from '../../types';

const row = (pay: string, recv = ''): RawRecord =>
  ({
    日期: '2026/11/01',
    分類: '餐飲',
    '付款(轉出)': pay,
    '收款(轉入)': recv,
    金額: '100',
    幣別: 'TWD',
    專案: '正常開銷',
  }) as RawRecord;

describe('forecastScope', () => {
  it('applies accountFilter and excludedAccounts together', () => {
    const personal = row('現金');
    const excluded = row('午餐帳戶');
    const shared = row('共享樂天帳戶');
    const scope = {
      accountFilter: ['現金', '將來銀行'] as const,
      excludedAccounts: ['午餐帳戶'],
    };
    expect(recordTouchesForecastScope(personal, scope)).toBe(true);
    expect(recordTouchesForecastScope(excluded, scope)).toBe(false);
    expect(recordTouchesForecastScope(shared, scope)).toBe(false);
    expect(filterRecordsForForecast([personal, excluded, shared], scope)).toEqual([personal]);
  });
});
