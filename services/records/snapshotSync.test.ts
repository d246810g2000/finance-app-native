import {
  parseCsvData,
  syncSnapshotByUid,
  validateSnapshotRecords,
  hasSnapshotLedgerChanges,
  SnapshotSyncError,
} from './csvImportService';
import type { RawRecord } from '../../types';

const base = {
  '時間': '12:00',
  '分類': '餐飲',
  '子分類': '午餐',
  '收款(轉入)': '',
  '付款(轉出)': '現金',
  '金額': '100',
  '幣別': 'TWD',
  '商家(公司)': 'Test',
  '專案': '正常開銷',
  '備註': '',
  '日期': '20250710',
  Periodic: '',
} as const;

function row(overrides: Partial<RawRecord> & { id: string }): RawRecord {
  return { ...base, ...overrides } as RawRecord;
}

function csvWith(...dataLines: string[]): string {
  return [
    '"meta","AndroMoney","20260101"',
    '"Id","幣別","金額","分類","子分類","日期","付款(轉出)","收款(轉入)","備註","Periodic","專案","商家(公司)","uid","時間"',
    ...dataLines,
  ].join('\n');
}

describe('Full Snapshot Sync', () => {
  it('first import adds all rows', () => {
    const incoming = [row({ id: 'a' }), row({ id: 'b', '金額': '200' })];
    validateSnapshotRecords(incoming);
    const result = syncSnapshotByUid([], incoming);
    expect(result).toMatchObject({ added: 2, updated: 0, unchanged: 0, removed: 0 });
    expect(result.records).toHaveLength(2);
  });

  it('identical snapshot is a no-op (0 changes)', () => {
    const existing = [
      row({ id: 'a', isReconciled: true }),
      row({ id: 'b', '金額': '200' }),
    ];
    const incoming = [
      row({ id: 'a' }),
      row({ id: 'b', '金額': '200' }),
    ];
    const result = syncSnapshotByUid(existing, incoming);
    expect(result).toMatchObject({ added: 0, updated: 0, unchanged: 2, removed: 0 });
    expect(hasSnapshotLedgerChanges(result)).toBe(false);
    expect(result.records.find((r) => r.id === 'a')?.isReconciled).toBe(true);
  });

  it('hasSnapshotLedgerChanges is true when rows differ', () => {
    const result = syncSnapshotByUid(
      [row({ id: 'a' })],
      [row({ id: 'a', '金額': '9' })],
    );
    expect(hasSnapshotLedgerChanges(result)).toBe(true);
  });

  it('adds new uid from CSV', () => {
    const result = syncSnapshotByUid(
      [row({ id: 'a' })],
      [row({ id: 'a' }), row({ id: 'c', '金額': '50' })],
    );
    expect(result.added).toBe(1);
    expect(result.unchanged).toBe(1);
    expect(result.records.map((r) => r.id).sort()).toEqual(['a', 'c']);
  });

  it('updates when AndroMoney fields differ', () => {
    const result = syncSnapshotByUid(
      [row({ id: 'a', '金額': '100', isReconciled: true })],
      [row({ id: 'a', '金額': '250' })],
    );
    expect(result).toMatchObject({ added: 0, updated: 1, unchanged: 0, removed: 0 });
    const next = result.records.find((r) => r.id === 'a')!;
    expect(next['金額']).toBe('250');
    expect(next.isReconciled).toBe(true);
  });

  it('removes local rows missing from CSV', () => {
    const result = syncSnapshotByUid(
      [row({ id: 'a' }), row({ id: 'b' })],
      [row({ id: 'b', '分類': '居家生活' })],
    );
    expect(result.removed).toBe(1);
    expect(result.updated).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].id).toBe('b');
  });

  it('never lets CSV override local isReconciled', () => {
    const result = syncSnapshotByUid(
      [row({ id: 'a', isReconciled: true })],
      [row({ id: 'a', isReconciled: false }) as RawRecord],
    );
    expect(result.records[0].isReconciled).toBe(true);
  });

  it('rejects missing UID before sync', () => {
    expect(() => validateSnapshotRecords([row({ id: '' })])).toThrow(SnapshotSyncError);
    expect(() => validateSnapshotRecords([{ ...base } as RawRecord])).toThrow(/UID/);
  });

  it('rejects duplicate UID before sync', () => {
    expect(() =>
      validateSnapshotRecords([row({ id: 'dup' }), row({ id: 'dup', '金額': '9' })]),
    ).toThrow(/重複/);
  });

  it('parseCsvData does not invent random ids', () => {
    const withUid = parseCsvData(csvWith(
      '"1","TWD","100","餐飲食品","午餐","20260101","現金","","","","正常開銷","","UID-AAA","1200"',
    ));
    expect(withUid[0].id).toBe('UID-AAA');

    const missingUid = parseCsvData(csvWith(
      '"","TWD","100","餐飲食品","午餐","20260101","現金","","","","正常開銷","","","1200"',
    ));
    expect(missingUid[0].id).toBeFalsy();
    expect(() => validateSnapshotRecords(missingUid)).toThrow(SnapshotSyncError);
  });
});
