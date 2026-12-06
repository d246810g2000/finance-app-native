import { detectOutlierTransactions, isExcludedOutlierProject } from './outlierTxnService';
import type { TransformedRecord } from '../../types';

function expense(
  id: string,
  date: string,
  amount: number,
  extra: Partial<TransformedRecord> = {},
): TransformedRecord {
  return {
    id,
    日期: date,
    記錄類型: '支出',
    主類別: '餐飲食品',
    子類別: '',
    專案: '正常開銷',
    帳戶: '現金',
    商家: '一般餐廳',
    金額: -amount,
    ...extra,
  } as TransformedRecord;
}

describe('outlierTxnService', () => {
  it('requires at least 5 history samples', () => {
    const rows = [
      expense('h1', '2026/01/05', 200),
      expense('h2', '2026/02/05', 220),
      expense('h3', '2026/03/05', 180),
      expense('h4', '2026/04/05', 210),
      expense('now', '2026/12/05', 5000),
    ];
    const insights = detectOutlierTransactions(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    expect(insights).toHaveLength(0);
  });

  it('flags amounts above median×3 / $1500 floor', () => {
    const hist = [
      expense('h1', '2026/01/05', 300),
      expense('h2', '2026/02/05', 300),
      expense('h3', '2026/03/05', 300),
      expense('h4', '2026/04/05', 300),
      expense('h5', '2026/05/05', 300),
      expense('h6', '2026/06/05', 300),
    ];
    const rows = [...hist, expense('big', '2026/12/04', 5000, { 商家: '高級餐廳' })];
    const insights = detectOutlierTransactions(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    expect(insights.some((i) => i.id === 'outlier-big')).toBe(true);
    expect(insights[0].recordIds).toEqual(['big']);
  });

  it('excludes travel and capital projects', () => {
    expect(isExcludedOutlierProject('250611-東京')).toBe(true);
    expect(isExcludedOutlierProject('裝潢家具')).toBe(true);
    expect(isExcludedOutlierProject('正常開銷')).toBe(false);

    const hist = [
      expense('h1', '2026/01/05', 300),
      expense('h2', '2026/02/05', 300),
      expense('h3', '2026/03/05', 300),
      expense('h4', '2026/04/05', 300),
      expense('h5', '2026/05/05', 300),
    ];
    const rows = [
      ...hist,
      expense('trip', '2026/12/03', 8000, { 專案: '250611-東京', 商家: '旅館' }),
    ];
    const insights = detectOutlierTransactions(rows, new Date(2026, 11, 1), new Date(2026, 11, 7));
    expect(insights.some((i) => i.id === 'outlier-trip')).toBe(false);
  });
});
