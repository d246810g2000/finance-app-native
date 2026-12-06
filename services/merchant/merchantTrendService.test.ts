import { computeMerchantTrends } from './merchantTrendService';
import type { TransformedRecord } from '../../types';

function row(
  partial: Partial<TransformedRecord> & Pick<TransformedRecord, 'id' | '日期' | '金額' | '商家'>,
): TransformedRecord {
  return {
    記錄類型: '支出',
    主類別: '餐飲食品',
    子類別: '',
    專案: '正常開銷',
    帳戶: '現金',
    ...partial,
  } as TransformedRecord;
}

describe('merchantTrendService', () => {
  it('compares open-month spend to same-elapsed prior months, not full months', () => {
    const rows: TransformedRecord[] = [
      row({ id: 'd1', 日期: '2026/12/03', 金額: -1800, 商家: '外送平台' }),
      // Nov 1–7 ~501, rest of month high
      row({ id: 'n1', 日期: '2026/11/02', 金額: -500, 商家: '外送平台' }),
      row({ id: 'n1b', 日期: '2026/11/05', 金額: -1, 商家: '外送平台' }),
      row({ id: 'n2', 日期: '2026/11/20', 金額: -6000, 商家: '外送平台' }),
      row({ id: 'o1', 日期: '2026/10/03', 金額: -500, 商家: '外送平台' }),
      row({ id: 'o1b', 日期: '2026/10/06', 金額: -1, 商家: '外送平台' }),
      row({ id: 'o2', 日期: '2026/10/22', 金額: -5500, 商家: '外送平台' }),
      row({ id: 's1', 日期: '2026/09/04', 金額: -500, 商家: '外送平台' }),
      row({ id: 's1b', 日期: '2026/09/06', 金額: -1, 商家: '外送平台' }),
      row({ id: 's2', 日期: '2026/09/18', 金額: -5000, 商家: '外送平台' }),
    ];
    const trends = computeMerchantTrends(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    const delivery = trends.find((t) => t.name === '外送平台');
    expect(delivery).toBeTruthy();
    expect(delivery!.monthSpend).toBe(1800);
    expect(delivery!.avgElapsedSpend).toBeGreaterThanOrEqual(500);
    expect(delivery!.avgElapsedSpend).toBeLessThan(600);
    expect(delivery!.avgFullMonthSpend).toBeGreaterThan(delivery!.avgElapsedSpend);
    expect(delivery!.deltaSpendPct).not.toBeNull();
    expect(delivery!.deltaSpendPct!).toBeGreaterThan(2);
  });

  it('marks new merchants without Infinity deltas', () => {
    const rows = [row({ id: 'x1', 日期: '2026/12/02', 金額: -900, 商家: '全新店家ABC' })];
    const trends = computeMerchantTrends(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    const neu = trends.find((t) => t.name === '全新店家ABC');
    expect(neu?.isNewMerchant).toBe(true);
    expect(neu?.deltaSpendPct).toBeNull();
  });

  it('ignores category-fallback merchant names', () => {
    const rows = [
      row({ id: 'c1', 日期: '2026/12/02', 金額: -800, 商家: '餐飲食品-午餐' }),
      row({ id: 'c2', 日期: '2026/11/02', 金額: -200, 商家: '餐飲食品-午餐' }),
      row({ id: 'c3', 日期: '2026/10/02', 金額: -200, 商家: '餐飲食品-午餐' }),
      row({ id: 'c4', 日期: '2026/09/02', 金額: -200, 商家: '餐飲食品-午餐' }),
    ];
    const trends = computeMerchantTrends(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    expect(trends.some((t) => t.name.startsWith('餐飲食品-'))).toBe(false);
  });
});
