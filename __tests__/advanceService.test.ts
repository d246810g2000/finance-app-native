import { buildAdvanceSummary, isAdvanceExpense, isAdvanceRecovery } from '../services/health/advanceService';
import type { RawRecord } from '../types';

const base = {
  '時間': '1200',
  '幣別': 'TWD',
  '商家(公司)': '',
  '備註': '',
  '專案': '',
};

function record(overrides: Partial<RawRecord>): RawRecord {
  return {
    ...base,
    id: `adv-${Math.random()}`,
    '日期': '20260701',
    '分類': '其他',
    '子分類': '代付',
    '付款(轉出)': '',
    '收款(轉入)': '',
    '金額': '1000',
    ...overrides,
  } as RawRecord;
}

const paid = (date: string, amount: string, account = '玉山 Unicard', extra: Partial<RawRecord> = {}) =>
  record({
    '日期': date,
    '分類': '其他',
    '子分類': '代付',
    '付款(轉出)': account,
    '金額': amount,
    ...extra,
  });

const recovered = (date: string, amount: string, account = '將來銀行', extra: Partial<RawRecord> = {}) =>
  record({
    '日期': date,
    '分類': '代付',
    '子分類': '代付',
    '收款(轉入)': account,
    '金額': amount,
    ...extra,
  });

describe('advanceService', () => {
  it('classifies the two sides of 代付', () => {
    expect(isAdvanceExpense(paid('20260701', '1000'))).toBe(true);
    expect(isAdvanceExpense(recovered('20260701', '1000'))).toBe(false);
    expect(isAdvanceRecovery(recovered('20260701', '1000'))).toBe(true);
    expect(isAdvanceRecovery(paid('20260701', '1000'))).toBe(false);
    expect(isAdvanceExpense(record({ '分類': '餐飲', '子分類': '' }))).toBe(false);
  });

  it('adds paid and recovered sides without touching unrelated records', () => {
    const summary = buildAdvanceSummary([
      paid('20260701', '1000'),
      paid('20260702', '500'),
      recovered('20260705', '1200'),
      record({ '分類': '餐飲', '子分類': '晚餐', '付款(轉出)': '現金', '金額': '9999' }),
    ]);

    expect(summary.paidTotal).toBe(1500);
    expect(summary.recoveredTotal).toBe(1200);
    expect(summary.outstanding).toBe(300);
    expect(summary.paidCount).toBe(2);
    expect(summary.recoveredCount).toBe(1);
    expect(summary.entries).toHaveLength(3);
    expect(summary.records).toHaveLength(3);
    expect(summary.firstDate).toBe('2026-07-01');
    expect(summary.lastDate).toBe('2026-07-05');
  });

  it('counts 退貨 as a recovery', () => {
    const summary = buildAdvanceSummary([
      paid('20260701', '2000'),
      recovered('20260703', '500', '將來銀行', { '子分類': '退貨' }),
    ]);
    expect(summary.recoveredTotal).toBe(500);
    expect(summary.outstanding).toBe(1500);
  });

  it('ignores transfers tagged 代付 on both sides', () => {
    const summary = buildAdvanceSummary([
      paid('20260701', '1000'),
      record({
        '分類': '代付',
        '子分類': '代付',
        '付款(轉出)': '玉山 Unicard',
        '收款(轉入)': '大戶 DAWHO',
        '金額': '764',
      }),
    ]);
    expect(summary.recoveredTotal).toBe(0);
    expect(summary.paidTotal).toBe(1000);
  });

  it('applies the account scope and the through date', () => {
    const records = [
      paid('20260601', '1000', '玉山 Unicard'),
      paid('20260701', '2000', '共享樂天帳戶'),
      recovered('20260702', '500', '將來銀行'),
      paid('20260801', '4000', '玉山 Unicard'),
    ];

    const personal = buildAdvanceSummary(records, {
      accountFilter: ['玉山 Unicard', '將來銀行'],
    });
    expect(personal.paidTotal).toBe(5000);
    expect(personal.recoveredTotal).toBe(500);

    const throughJuly = buildAdvanceSummary(records, { through: new Date(2026, 6, 31) });
    expect(throughJuly.paidTotal).toBe(3000);
    expect(throughJuly.outstanding).toBe(2500);
  });

  it('groups monthly net and sorts the newest entry first', () => {
    const summary = buildAdvanceSummary([
      paid('20260601', '1000'),
      paid('20260701', '2000'),
      recovered('20260715', '1500'),
    ]);

    expect(summary.months).toEqual([
      { monthKey: '2026-06', paid: 1000, recovered: 0, net: 1000 },
      { monthKey: '2026-07', paid: 2000, recovered: 1500, net: 500 },
    ]);
    expect(summary.entries[0].dateKey).toBe('2026-07-15');
    expect(summary.entries[summary.entries.length - 1].dateKey).toBe('2026-06-01');
  });

  it('returns an empty summary when nothing matches', () => {
    const summary = buildAdvanceSummary([]);
    expect(summary.outstanding).toBe(0);
    expect(summary.entries).toEqual([]);
  });

  it('ages the oldest unrecovered advance with FIFO allocation', () => {
    const summary = buildAdvanceSummary([
      paid('20260101', '1000'),
      paid('20260301', '2000'),
      // 1 月那筆先被收回，3 月那筆只收回 500。
      recovered('20260305', '1000'),
      recovered('20260310', '500'),
    ], { through: new Date(2026, 3, 1) });

    expect(summary.outstanding).toBe(1500);
    expect(summary.outstandingCount).toBe(1);
    expect(summary.oldestOutstandingDate).toBe('2026-03-01');
    expect(summary.oldestOutstandingDays).toBe(31);
  });

  it('reports no aging once everything is recovered', () => {
    const summary = buildAdvanceSummary([
      paid('20260101', '1000'),
      recovered('20260110', '1000'),
    ], { through: new Date(2026, 3, 1) });

    expect(summary.outstanding).toBe(0);
    expect(summary.outstandingCount).toBe(0);
    expect(summary.oldestOutstandingDate).toBeNull();
    expect(summary.oldestOutstandingDays).toBeNull();
  });
});
