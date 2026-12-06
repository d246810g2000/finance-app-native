import { syncSnapshotByUid } from '../records/csvImportService';
import { RawRecord } from '../../types';

describe('syncSnapshotByUid reconciliation ownership', () => {
  const base = {
    '時間': '12:00',
    '分類': '餐飲',
    '子分類': '測試',
    '收款(轉入)': '',
    '付款(轉出)': '台新 GoGo 卡',
    '金額': '100',
    '幣別': 'TWD',
    '商家(公司)': 'Test',
    '專案': '日常',
    '備註': '',
    '日期': '20250710',
  };

  it('preserves local isReconciled when AndroMoney fields change', () => {
    const existing: RawRecord[] = [
      {
        ...base,
        id: 'a1',
        isReconciled: true,
      } as RawRecord,
    ];
    const incoming: RawRecord[] = [
      { ...base, id: 'a1', '金額': '200' } as RawRecord,
    ];

    const result = syncSnapshotByUid(existing, incoming);
    const row = result.records.find(r => r.id === 'a1')!;
    expect(row['金額']).toBe('200');
    expect(row.isReconciled).toBe(true);
    expect(result.updated).toBe(1);
  });

  it('never lets CSV override local isReconciled', () => {
    const existing: RawRecord[] = [
      { ...base, id: 'a1', isReconciled: true } as RawRecord,
    ];
    const incoming: RawRecord[] = [
      { ...base, id: 'a1', isReconciled: false } as RawRecord,
    ];

    const result = syncSnapshotByUid(existing, incoming);
    const row = result.records.find(r => r.id === 'a1')!;
    expect(row.isReconciled).toBe(true);
  });

  it('strips legacy postponedToPeriod on update', () => {
    const existing: RawRecord[] = [
      { ...base, id: 'a1', isReconciled: true, postponedToPeriod: '2025-08' } as any,
    ];
    const incoming: RawRecord[] = [
      { ...base, id: 'a1', '金額': '120' } as RawRecord,
    ];
    const result = syncSnapshotByUid(existing, incoming);
    const row = result.records.find(r => r.id === 'a1') as any;
    expect(row.isReconciled).toBe(true);
    expect(row.postponedToPeriod).toBeUndefined();
  });
});
