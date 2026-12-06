import {
  detectRecurringCharges,
  getUpcomingPayments,
} from '../services/health/financialHealthService';
import { parsePeriodic, formatRecurringCadence } from '../services/health/recurringCharges';
import { RawRecord } from '../types';

const base = {
  '時間': '1400',
  '子分類': '測試',
  '幣別': 'TWD',
  '商家(公司)': '',
  '備註': '',
};

function expense(date: string, category: string, amount: string, extra: Partial<RawRecord> = {}): RawRecord {
  return {
    ...base,
    '日期': date,
    '分類': category,
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    '金額': amount,
    '專案': '正常開銷',
    ...extra,
  } as RawRecord;
}

const MONTHLY_INSURANCE = '1|20230115||null|2|1';

describe('recurringCharges', () => {
  it('parsePeriodic reads AndroMoney type|start|end|times|unit|every', () => {
    const parsed = parsePeriodic('1|20230115|20261215|null|2|1');
    expect(parsed).toEqual({
      startYmd: '20230115',
      endYmd: '20261215',
      times: null,
      unit: 'month',
      every: 1,
    });
  });

  it('groups empty-merchant insurance by Periodic, not merchant heuristics', () => {
    const records = [
      expense('2026/04/15', '保險', '1044', { id: 'a', Periodic: MONTHLY_INSURANCE, '子分類': '傷害險' }),
      expense('2026/05/15', '保險', '1048', { id: 'b', Periodic: MONTHLY_INSURANCE, '子分類': '傷害險' }),
      expense('2026/06/15', '保險', '1061', { id: 'c', Periodic: MONTHLY_INSURANCE, '子分類': '傷害險' }),
      expense('2026/07/15', '保險', '1044', { id: 'd', Periodic: MONTHLY_INSURANCE, '子分類': '傷害險' }),
    ];
    const charges = detectRecurringCharges(records);
    expect(charges).toHaveLength(1);
    expect(charges[0].source).toBe('periodic');
    expect(charges[0].merchant).toBe('傷害險');
    expect(charges[0].occurrences).toBe(4);
    expect(charges[0].recordIds).toEqual(['a', 'b', 'c', 'd']);
    expect(formatRecurringCadence(charges[0])).toBe('每月');
    expect(charges[0].nextDate).toBe('2026/08/15');
  });

  it('skips cheap inferred drinks under $100', () => {
    const records = [
      expense('2026/07/01', '餐飲', '50', { '商家(公司)': '五十嵐' }),
      expense('2026/07/08', '餐飲', '50', { '商家(公司)': '五十嵐' }),
      expense('2026/07/15', '餐飲', '50', { '商家(公司)': '五十嵐' }),
      expense('2026/07/22', '餐飲', '50', { '商家(公司)': '五十嵐' }),
    ];
    const charges = detectRecurringCharges(records);
    expect(charges.some((charge) => charge.merchant.includes('五十嵐'))).toBe(false);
  });

  it('does not also infer a Periodic series', () => {
    const records = [
      expense('2026/04/10', '訂閱', '390', { id: 'n1', Periodic: MONTHLY_INSURANCE, '商家(公司)': 'Netflix' }),
      expense('2026/05/10', '訂閱', '390', { id: 'n2', Periodic: MONTHLY_INSURANCE, '商家(公司)': 'Netflix' }),
      expense('2026/06/10', '訂閱', '390', { id: 'n3', Periodic: MONTHLY_INSURANCE, '商家(公司)': 'Netflix' }),
      expense('2026/07/10', '訂閱', '390', { id: 'n4', Periodic: MONTHLY_INSURANCE, '商家(公司)': 'Netflix' }),
    ];
    const charges = detectRecurringCharges(records);
    const netflix = charges.filter((charge) => charge.merchant.includes('Netflix'));
    expect(netflix).toHaveLength(1);
    expect(netflix[0].source).toBe('periodic');
  });

  it('stops upcoming payments after Periodic endDate', () => {
    const periodic = '1|20260410|20260710|null|2|1';
    const records = [
      expense('2026/04/10', '訂閱', '390', { id: 'e1', Periodic: periodic, '商家(公司)': '季刊' }),
      expense('2026/05/10', '訂閱', '390', { id: 'e2', Periodic: periodic, '商家(公司)': '季刊' }),
      expense('2026/06/10', '訂閱', '390', { id: 'e3', Periodic: periodic, '商家(公司)': '季刊' }),
      expense('2026/07/10', '訂閱', '390', { id: 'e4', Periodic: periodic, '商家(公司)': '季刊' }),
    ];
    const charges = detectRecurringCharges(records);
    expect(charges[0].endDate).toBe('2026/07/10');
    const upcoming = getUpcomingPayments(charges, new Date(2026, 6, 11));
    expect(upcoming.some((item) => item.merchant.includes('季刊'))).toBe(false);
  });
});
