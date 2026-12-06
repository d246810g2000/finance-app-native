import { isSystemRecord } from './attribution';
import { filterAndSortRecords } from '../ledger/aggregationService';
import { transformRecord } from '../records/recordTransform';
import type { RawRecord } from '../../types';

function raw(overrides: Partial<RawRecord>): RawRecord {
  return {
    id: '1',
    '日期': '20260701',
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

describe('SYSTEM scope', () => {
  it('keeps SYSTEM in raw storage shape but drops from ledger filter / transform', () => {
    const system = raw({ id: 'sys', '分類': 'SYSTEM', '子分類': 'INIT_AMOUNT' });
    const expense = raw({ id: 'exp' });
    expect(isSystemRecord(system)).toBe(true);
    expect(isSystemRecord(expense)).toBe(false);

    const filtered = filterAndSortRecords(
      [system, expense],
      new Date(2026, 6, 1),
      new Date(2026, 6, 31),
    );
    expect(filtered.map((r) => r.id)).toEqual(['exp']);
    expect(transformRecord(system)).toBeNull();
    expect(transformRecord(expense)).not.toBeNull();
  });
});
