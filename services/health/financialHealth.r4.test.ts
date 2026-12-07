/**
 * P0 Round4：全頁期間一致、分數比較口徑、未來月封鎖。
 */
import { computeBehaviorStats } from './financialHealthBehavior';
import { computeCashFlowSplitMonth, computeCashflowSankey } from './financialHealthSankey';
import { computeHealthScore } from './financialHealthScore';
import { HEALTH_SCORE_WEIGHTS } from './financialHealthTypes';
import type { BudgetGlobalConfig, RawRecord } from '../../types';

const config: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '共同開銷', '住家支出'],
  splitProjects: ['共同開銷'],
  projectGroups: { 住家支出: 'fixed' },
};

const base = {
  時間: '1200',
  子分類: '',
  幣別: 'TWD',
  '商家(公司)': '',
  備註: '',
};

function expense(
  date: string,
  category: string,
  amount: string,
  extra: Partial<RawRecord> = {},
): RawRecord {
  return {
    ...base,
    日期: date,
    分類: category,
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    金額: amount,
    專案: '正常開銷',
    ...extra,
  } as RawRecord;
}

function income(date: string, amount: string): RawRecord {
  return {
    ...base,
    日期: date,
    分類: '薪資',
    '付款(轉出)': '',
    '收款(轉入)': '將來銀行',
    金額: amount,
    專案: '正常開銷',
  } as RawRecord;
}

describe('R4 P0 period consistency', () => {
  it('blocks normal health score for future months even with pre-booked txns', () => {
    const records = [
      income('2027/01/05', '80000'),
      expense('2027/01/10', '餐飲', '5000'),
    ];
    const result = computeHealthScore(records, new Date(2027, 0, 1), config, [], {
      asOf: new Date(2026, 11, 8),
    });
    expect(result.score).toBeNull();
    expect(result.insufficientData).toBe(true);
    expect(result.kpi.income).toBe(0);
    expect(result.kpi.expense).toBe(0);
  });

  it('aligns Sankey expense with open-month MTD KPI (excludes late-month prebook)', () => {
    const records = [
      income('2026/12/01', '50000'),
      expense('2026/12/03', '餐飲', '1000'),
      expense('2026/12/25', '餐飲', '9000'),
    ];
    const asOf = new Date(2026, 11, 8);
    const month = new Date(2026, 11, 1);
    const score = computeHealthScore(records, month, config, [], { asOf });
    const sankey = computeCashflowSankey(records, month, config, { asOf });
    const split = computeCashFlowSplitMonth(records, month, config, { asOf });
    expect(score.kpi.expense).toBe(1000);
    expect(sankey.expense).toBe(1000);
    expect(split.livingExpense).toBe(1000);
  });

  it('behavior avgDaily uses asOf elapsed days and excludes future-dated spend', () => {
    const records = [
      expense('2026/12/02', '餐飲', '7000'),
      expense('2026/12/25', '餐飲', '21000'),
    ];
    const stats = computeBehaviorStats(records, new Date(2026, 11, 1), {
      asOf: new Date(2026, 11, 7),
    });
    // 只計 7000；經過 7 天 → 日均 1000（不含 12/25）
    expect(stats.txnCount).toBe(1);
    expect(stats.avgDaily).toBe(1000);
  });

  it('stability compares extrapolated living spend to full prior month, not prior MTD', () => {
    // 上月完整：生活支出 18000；本月前 7 天變動 5000 → 推估 ≈ 5000*(31/7)≈22143
    // 若誤拿上月前 7 天 5000 對比推估，穩定度會被拉低
    const records = [
      income('2026/11/01', '80000'),
      expense('2026/11/03', '餐飲', '5000'),
      expense('2026/11/20', '餐飲', '13000'),
      income('2026/12/01', '80000'),
      expense('2026/12/03', '餐飲', '5000'),
    ];
    const open = computeHealthScore(records, new Date(2026, 11, 1), config, [], {
      asOf: new Date(2026, 11, 7),
    });
    // 推估 ≈ 22143 vs 上月完整 18000 → ratio ≈ 1.23 → 14 分（≤1.3）
    // 若對上月 MTD 5000 → ratio ≈ 4.4 → 僅 4 分
    expect(open.breakdown.stability).toBe(14);
  });

  it('livingSurplus uses MTD living net, not extrapolated full-month spend', () => {
    const records = [
      income('2026/12/01', '10000'),
      expense('2026/12/02', '餐飲', '1000'),
    ];
    const open = computeHealthScore(records, new Date(2026, 11, 1), config, [], {
      asOf: new Date(2026, 11, 7),
    });
    // MTD：收入 10000、支出 1000 → 結餘率 90% → 滿分
    // 若誤用推估整月支出 ≈ 1000*(31/7)≈4429 仍 ≥20% 也可能滿分；
    // 再造極端：MTD 結餘正、推估整月會變負
    expect(open.breakdown.livingSurplus).toBe(HEALTH_SCORE_WEIGHTS.livingSurplus);

    const paced = computeHealthScore(
      [
        income('2026/12/01', '10000'),
        expense('2026/12/02', '餐飲', '3000'),
      ],
      new Date(2026, 11, 1),
      config,
      [],
      { asOf: new Date(2026, 11, 3) },
    );
    // MTD：10000-3000 = +70% → 滿分
    // 推估整月支出 3000*(31/3)≈31000 → 對收入為負結餘 → 若混用會變成 0
    expect(paced.breakdown.livingSurplus).toBe(HEALTH_SCORE_WEIGHTS.livingSurplus);
  });
});
