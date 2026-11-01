import {
  buildDataQualityReport,
  flattenDuplicateRecords,
  flattenUntaggedRecords,
  groupUntaggedRecords,
} from '../services/dataQualityService';
import type { RawRecord } from '../types';

const base = {
  '時間': '1200',
  '幣別': 'TWD',
  '商家(公司)': '',
  '備註': '',
  '專案': '',
};

let seq = 0;

function record(overrides: Partial<RawRecord>): RawRecord {
  seq += 1;
  return {
    ...base,
    id: `dq-${seq}`,
    '日期': '20260901',
    '分類': '餐飲食品',
    '子分類': '晚餐',
    '付款(轉出)': '玉山 Unicard',
    '收款(轉入)': '',
    '金額': '1000',
    ...overrides,
  } as RawRecord;
}

const TODAY = new Date(2026, 9, 28);

describe('duplicate candidates', () => {
  it('groups expenses that share date, amount, category, account and project', () => {
    const report = buildDataQualityReport([
      record({}),
      record({}),
    ], { today: TODAY });

    expect(report.duplicateGroups).toHaveLength(1);
    expect(report.duplicateRecordCount).toBe(2);
    expect(report.duplicateGroups[0]).toMatchObject({
      dateKey: '2026-09-01',
      amountTwd: 1000,
      category: '餐飲食品',
      subcategory: '晚餐',
      account: '玉山 Unicard',
    });
  });

  it('does not flag similar rows recorded under different projects (travel is deliberate)', () => {
    const report = buildDataQualityReport([
      record({ '專案': '260115-大阪', '付款(轉出)': '玉山 Unicard' }),
      record({ '專案': '260115-大阪', '付款(轉出)': '共享樂天帳戶' }),
    ], { today: TODAY });

    expect(report.duplicateGroups).toHaveLength(0);
  });

  it('does not flag rows that only differ by subcategory or amount', () => {
    const report = buildDataQualityReport([
      record({ '子分類': '晚餐' }),
      record({ '子分類': '午餐' }),
      record({ '金額': '1001' }),
    ], { today: TODAY });

    expect(report.duplicateGroups).toHaveLength(0);
  });

  it('only looks at expenses', () => {
    const report = buildDataQualityReport([
      record({ '付款(轉出)': '', '收款(轉入)': '富邦銀行', '分類': '一般收入', '子分類': '公司薪資' }),
      record({ '付款(轉出)': '', '收款(轉入)': '富邦銀行', '分類': '一般收入', '子分類': '公司薪資' }),
    ], { today: TODAY });

    expect(report.duplicateGroups).toHaveLength(0);
  });

  it('keeps group members adjacent when flattened', () => {
    const report = buildDataQualityReport([
      record({ '日期': '20260901' }),
      record({ '日期': '20260902' }),
      record({ '日期': '20260902' }),
    ], { today: TODAY });

    expect(report.duplicateGroups).toHaveLength(1);
    const flat = flattenDuplicateRecords(report);
    expect(flat).toHaveLength(2);
    expect(flat.every((row) => row['日期'] === '20260902')).toBe(true);
  });
});

describe('untagged expenses', () => {
  it('sums expenses without a project and ranks buckets by amount', () => {
    const report = buildDataQualityReport([
      record({ '專案': '', '子分類': '晚餐', '金額': '300' }),
      record({ '專案': '', '子分類': '晚餐', '金額': '200' }),
      record({ '專案': '', '子分類': '診所就醫', '金額': '900' }),
      record({ '專案': '共同開銷', '子分類': '晚餐', '金額': '5000' }),
    ], { today: TODAY });

    expect(report.untagged.count).toBe(3);
    expect(report.untagged.amountTwd).toBe(1400);
    expect(report.untagged.expenseTotalTwd).toBe(6400);
    expect(report.untagged.share).toBeCloseTo(1400 / 6400, 6);
    expect(report.untagged.buckets.map((bucket) => bucket.label)).toEqual(['診所就醫', '晚餐']);
    expect(report.untagged.buckets[1]).toMatchObject({ count: 2, amountTwd: 500 });
  });

  it('ignores 代付, transfers and SYSTEM rows', () => {
    const report = buildDataQualityReport([
      record({ '分類': '其他', '子分類': '代付', '付款(轉出)': '玉山 Unicard', '金額': '700' }),
      record({ '付款(轉出)': '將來銀行', '收款(轉入)': '玉山 Unicard', '金額': '800' }),
      record({ '分類': 'SYSTEM', '子分類': 'INIT_AMOUNT', '付款(轉出)': '', '收款(轉入)': '現金', '金額': '900' }),
      record({ '子分類': '晚餐', '金額': '100' }),
    ], { today: TODAY });

    expect(report.untagged.count).toBe(1);
    expect(report.untagged.amountTwd).toBe(100);
    expect(report.untagged.expenseTotalTwd).toBe(100);
  });

  it('flattens the same rows the summary counted', () => {
    const rows = [
      record({ '子分類': '晚餐', '金額': '300' }),
      record({ '子分類': '晚餐', '金額': '200', '日期': '20260815' }),
      record({ '專案': '共同開銷', '金額': '5000' }),
    ];
    const report = buildDataQualityReport(rows, { today: TODAY });
    expect(flattenUntaggedRecords(rows, { today: TODAY })).toHaveLength(report.untagged.count);
  });
});

describe('report scope and counters', () => {
  it('skips hidden accounts', () => {
    const report = buildDataQualityReport([
      record({ '付款(轉出)': '隱藏卡', '子分類': '晚餐' }),
      record({ '付款(轉出)': '玉山 Unicard', '子分類': '晚餐' }),
    ], { today: TODAY, excludedAccounts: ['隱藏卡'] });

    expect(report.untagged.count).toBe(1);
    expect(report.untagged.expenseTotalTwd).toBe(1000);
    expect(report.datedCount).toBe(1);
  });

  it('counts future dates, missing time and empty merchant field', () => {
    const report = buildDataQualityReport([
      record({ '日期': '20261115', '時間': '' }),
      record({ '日期': '20260901', '商家(公司)': '全聯' }),
    ], { today: TODAY });

    expect(report.futureDatedCount).toBe(1);
    expect(report.missingTimeCount).toBe(1);
    expect(report.emptyMerchantFieldCount).toBe(1);
    expect(report.datedCount).toBe(2);
  });

  it('reports a clean dataset as zero issues', () => {
    const report = buildDataQualityReport([
      record({ '專案': '正常開銷', '日期': '20260901' }),
    ], { today: TODAY });

    expect(report.issueCount).toBe(0);
    expect(report.duplicateGroups).toHaveLength(0);
    expect(report.untagged.count).toBe(0);
    expect(report.untagged.share).toBe(0);
  });
});

describe('untagged grouping for batch assignment', () => {
  it('groups by subcategory and totals match the report', () => {
    const records = [
      record({ '子分類': '晚餐', '金額': '300' }),
      record({ '子分類': '晚餐', '金額': '200' }),
      record({ '子分類': '早餐', '金額': '100' }),
      // 已標專案、轉帳、隱藏帳戶都不算未標。
      record({ '子分類': '晚餐', '專案': '正常開銷' }),
      record({ '分類': '轉帳', '子分類': '', '付款(轉出)': '玉山 Unicard', '收款(轉入)': 'Richart' }),
      record({ '子分類': '晚餐', '付款(轉出)': '隱藏卡' }),
    ];
    const options = { excludedAccounts: ['隱藏卡'], today: TODAY };

    const report = buildDataQualityReport(records, options);
    const groups = groupUntaggedRecords(records, options);

    expect(report.untagged.count).toBe(3);
    expect(groups.map((group) => group.label)).toEqual(['晚餐', '早餐']);
    expect(groups[0]).toMatchObject({ count: 2, amountTwd: 500 });
    expect(groups[1]).toMatchObject({ count: 1, amountTwd: 100 });
    expect(groups.reduce((sum, group) => sum + group.count, 0)).toBe(report.untagged.count);
    expect(groups.reduce((sum, group) => sum + group.records.length, 0)).toBe(report.untagged.count);
  });

  it('falls back to the main category when there is no subcategory', () => {
    const groups = groupUntaggedRecords([
      record({ '分類': '醫療保健', '子分類': '' }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].label).toBe('醫療保健');
  });
});
