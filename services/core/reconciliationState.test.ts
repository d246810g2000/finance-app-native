import type { RawRecord } from '../../types';
import { applyReconciliationPatches } from './reconciliationState';

const base = {
  日期: '20260101',
  金額: '100',
  幣別: 'TWD',
  分類: '餐飲食品',
  '付款(轉出)': '現金',
} as RawRecord;

describe('applyReconciliationPatches', () => {
  it('toggles isReconciled without touching other fields', () => {
    const records = [{ ...base, id: 'a' }, { ...base, id: 'b', isReconciled: true }];
    const result = applyReconciliationPatches(records, [
      { id: 'a', patch: { isReconciled: true } },
      { id: 'b', patch: { isReconciled: false } },
    ]);
    expect(result.changed).toBe(true);
    expect(result.records[0].isReconciled).toBe(true);
    expect(result.records[1].isReconciled).toBeUndefined();
    expect(result.applied).toHaveLength(2);
  });

  it('no-ops when values already match', () => {
    const records = [{ ...base, id: 'a', isReconciled: true }];
    const result = applyReconciliationPatches(records, [
      { id: 'a', patch: { isReconciled: true } },
    ]);
    expect(result.changed).toBe(false);
    expect(result.records).toBe(records);
  });
});
