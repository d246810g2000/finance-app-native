import { buildSearchMetadata } from './FinanceContext';
import type { RawRecord } from '../types';

function raw(overrides: Partial<RawRecord>): RawRecord {
  return {
    '日期': '20260715',
    '時間': '1200',
    '分類': '餐飲',
    '子分類': '',
    '幣別': 'TWD',
    '金額': '100',
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    '商家(公司)': '',
    '備註': '',
    '專案': '正常開銷',
    ...overrides,
  } as RawRecord;
}

describe('buildSearchMetadata', () => {
  it('aggregates categories, accounts, projects and date bounds', () => {
    const meta = buildSearchMetadata([
      raw({ '日期': '20260101', '分類': '餐飲', '專案': '正常開銷', '付款(轉出)': '現金' }),
      raw({
        '日期': '20261231',
        '分類': 'SYSTEM',
        '專案': '共同開銷',
        '收款(轉入)': '銀行',
        '付款(轉出)': '',
      }),
      raw({ '日期': '20260601', '分類': '交通', '專案': '正常開銷', '付款(轉出)': '悠遊卡' }),
    ]);

    expect(meta.categories).toEqual(['交通', '餐飲']);
    expect(meta.accounts).toEqual(['悠遊卡', '現金', '銀行']);
    expect(meta.projects).toEqual(['共同開銷', '正常開銷']);
    expect(meta.minDate.getFullYear()).toBe(2026);
    expect(meta.minDate.getMonth()).toBe(0);
    expect(meta.maxDate.getMonth()).toBe(11);
  });

  it('handles empty records', () => {
    const meta = buildSearchMetadata([]);
    expect(meta.categories).toEqual([]);
    expect(meta.accounts).toEqual([]);
    expect(meta.maxDate).toBeInstanceOf(Date);
  });
});
