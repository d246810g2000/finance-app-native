import { dataQualityFingerprint } from './dataQualityFingerprint';
import type { RawRecord } from '../../types';

const base: RawRecord = {
  id: 'r1',
  日期: '2026/12/01',
  時間: '1200',
  分類: '餐飲',
  子分類: '',
  幣別: 'TWD',
  '付款(轉出)': '現金',
  '收款(轉入)': '',
  金額: '100',
  專案: '正常開銷',
  '商家(公司)': '全聯',
  備註: '晚餐',
} as RawRecord;

describe('dataQualityFingerprint', () => {
  it('changes when merchant, note, or time changes', () => {
    const original = dataQualityFingerprint([], undefined, [base]);
    expect(dataQualityFingerprint([], undefined, [{ ...base, 時間: '1800' } as RawRecord])).not.toBe(
      original,
    );
    expect(
      dataQualityFingerprint([], undefined, [{ ...base, '商家(公司)': '家樂福' } as RawRecord]),
    ).not.toBe(original);
    expect(dataQualityFingerprint([], undefined, [{ ...base, 備註: '午餐' } as RawRecord])).not.toBe(
      original,
    );
  });

  it('changes when amount changes (regression)', () => {
    const original = dataQualityFingerprint([], undefined, [base]);
    expect(dataQualityFingerprint([], undefined, [{ ...base, 金額: '200' } as RawRecord])).not.toBe(
      original,
    );
  });
});
