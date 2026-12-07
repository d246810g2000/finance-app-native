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

  it('averages three history months including zero-spend months', () => {
    const rows: TransformedRecord[] = [
      row({ id: 'd1', 日期: '2026/12/03', 金額: -3000, 商家: '間歇咖啡' }),
      row({ id: 'n1', 日期: '2026/11/03', 金額: -2000, 商家: '間歇咖啡' }),
      // 10 月同期間無消費
      row({ id: 's1', 日期: '2026/09/03', 金額: -1000, 商家: '間歇咖啡' }),
      // 湊歷史筆數，避免 lowConfidence
      ...Array.from({ length: 4 }, (_, i) =>
        row({ id: `n${i + 2}`, 日期: '2026/11/04', 金額: -1, 商家: '間歇咖啡' }),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        row({ id: `s${i + 2}`, 日期: '2026/09/04', 金額: -1, 商家: '間歇咖啡' }),
      ),
    ];
    const trends = computeMerchantTrends(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    const shop = trends.find((t) => t.name === '間歇咖啡');
    expect(shop).toBeTruthy();
    // (2000+4) + 0 + (1000+4) = 3008 → /3 ≈ 1003；若跳過 0 元月會變成 ~1504
    expect(shop!.avgElapsedSpend).toBeGreaterThanOrEqual(1000);
    expect(shop!.avgElapsedSpend).toBeLessThan(1100);
    expect(shop!.recordIds).toEqual(['d1']);
  });

  it('does not treat returning quiet merchants as new', () => {
    const rows: TransformedRecord[] = [
      row({ id: 'd1', 日期: '2026/12/02', 金額: -800, 商家: '老店重現' }),
      row({ id: 'old', 日期: '2026/05/10', 金額: -500, 商家: '老店重現' }),
    ];
    const trends = computeMerchantTrends(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    const shop = trends.find((t) => t.name === '老店重現');
    expect(shop?.isNewMerchant).toBe(false);
    expect(shop?.lowConfidence).toBe(true);
    expect(shop?.deltaSpendPct).toBeNull();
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
