import {
  parseCsvData,
  CsvParseError,
  previewSnapshotDiff,
  syncSnapshotByUid,
  validateSnapshotRecords,
  SnapshotSyncError,
} from './csvImportService';
import type { RawRecord } from '../../types';
import { convertAmountToTwd } from '../core/financialPolicy';

const HEADER =
  '"Id","幣別","金額","分類","子分類","日期","付款(轉出)","收款(轉入)","備註","Periodic","專案","商家(公司)","uid","時間"';

function csv(...dataLines: string[]): string {
  return [
    '"Google Documents","理財幫手AndroMoney","20260101"',
    HEADER,
    ...dataLines,
  ].join('\n');
}

function dataRow(opts: {
  id?: string;
  uid?: string | null;
  amount?: string;
  currency?: string;
  category?: string;
  note?: string;
}): string {
  const id = opts.id ?? '1';
  const uid = opts.uid === null ? '' : (opts.uid ?? `UID-${id}`);
  const amount = opts.amount ?? '100';
  const currency = opts.currency ?? 'TWD';
  const category = opts.category ?? '餐飲食品';
  const note = (opts.note ?? '').replace(/"/g, '""');
  return [
    `"${id}"`,
    `"${currency}"`,
    `"${amount}"`,
    `"${category}"`,
    '"午餐"',
    '"20260101"',
    '"現金"',
    '""',
    `"${note}"`,
    '""',
    '"正常開銷"',
    '""',
    uid ? `"${uid}"` : '""',
    '"1200"',
  ].join(',');
}

describe('CSV parse safety', () => {
  it('rejects unpaired quotes', () => {
    const broken = [
      '"meta","AndroMoney","20260101"',
      HEADER,
      '"1","TWD","100","餐飲食品","午餐","20260101","現金","","unclosed note',
    ].join('\n');
    expect(() => parseCsvData(broken)).toThrow(CsvParseError);
    try {
      parseCsvData(broken);
    } catch (error) {
      expect((error as CsvParseError).code).toBe('UNPAIRED_QUOTES');
    }
  });

  it('rejects missing required headers', () => {
    const noUidHeader = [
      '"meta","AndroMoney","20260101"',
      '"Id","幣別","金額","分類","日期"',
      '"1","TWD","100","餐飲","20260101"',
    ].join('\n');
    expect(() => parseCsvData(noUidHeader)).toThrow(/必要欄位/);
  });

  it('rejects column count mismatch', () => {
    const shortRow = [
      '"meta","AndroMoney","20260101"',
      HEADER,
      '"1","TWD","100","餐飲食品"',
    ].join('\n');
    expect(() => parseCsvData(shortRow)).toThrow(CsvParseError);
    try {
      parseCsvData(shortRow);
    } catch (error) {
      expect((error as CsvParseError).code).toBe('COLUMN_COUNT');
    }
  });

  it('keeps multiline notes and foreign currency rows', () => {
    const multilineNote = '商家:測試\n品項,含逗號';
    const text = csv(
      dataRow({ id: '1', uid: 'UID-ML', note: multilineNote }),
      dataRow({ id: '2', uid: 'UID-JPY', currency: 'JPY', amount: '1000' }),
    );
    const rows = parseCsvData(text);
    expect(rows).toHaveLength(2);
    expect(String(rows[0]['備註'])).toContain('商家:測試');
    expect(String(rows[0]['備註'])).toContain('品項,含逗號');
    expect(rows[1]['幣別']).toBe('JPY');
    expect(convertAmountToTwd(rows[1]['金額'], rows[1]['幣別'])).toBeGreaterThan(0);
    validateSnapshotRecords(rows);
  });

  it('incomplete CSV preview shows removals without requiring apply', () => {
    const full = parseCsvData(csv(
      dataRow({ id: '1', uid: 'A' }),
      dataRow({ id: '2', uid: 'B' }),
      dataRow({ id: '3', uid: 'C' }),
      dataRow({ id: '4', uid: 'D' }),
    ));
    const partial = parseCsvData(csv(
      dataRow({ id: '1', uid: 'A' }),
    ));
    const preview = previewSnapshotDiff(full, partial);
    expect(preview.removed).toBe(3);
    expect(preview.removedRatio).toBeGreaterThan(0.5);
    const restored = syncSnapshotByUid(full, full);
    expect(restored.unchanged).toBe(4);
    expect(restored.removed).toBe(0);
  });

  it('rejects missing / duplicate UID before sync', () => {
    // Id 與 uid 皆空才算缺少穩定鍵（僅缺 uid 時仍可用 Id）
    const missingLine = [
      '""', '"TWD"', '"100"', '"餐飲食品"', '"午餐"', '"20260101"',
      '"現金"', '""', '""', '""', '"正常開銷"', '""', '""', '"1200"',
    ].join(',');
    const missing = parseCsvData(csv(missingLine));
    expect(missing[0].id).toBeFalsy();
    expect(() => validateSnapshotRecords(missing)).toThrow(SnapshotSyncError);

    expect(() =>
      validateSnapshotRecords([
        { id: 'dup' } as RawRecord,
        { id: 'dup' } as RawRecord,
      ]),
    ).toThrow(/重複/);
  });
});
