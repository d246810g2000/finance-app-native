import { convertAmountToTwd, resolveExchangeRate } from '../core/financialPolicy';
import {
  parseCsvData,
  previewSnapshotDiff,
  syncSnapshotByUid,
  hasSnapshotLedgerChanges,
} from './csvImportService';

const HEADER =
  '"Id","幣別","金額","分類","子分類","日期","付款(轉出)","收款(轉入)","備註","Periodic","專案","商家(公司)","uid","時間"';

function csv(...rows: string[]): string {
  return ['"Google Documents","理財幫手AndroMoney","20260101"', HEADER, ...rows].join('\n');
}

describe('historical FX snapshot compatibility', () => {
  it('imports legacy foreign-currency rows and keeps TWD conversion stable across re-sync', () => {
    const text = csv(
      '"1","JPY","1000","餐飲食品","午餐","20240115","現金","","東京便當","","250611-東京","","UID-JPY","1200"',
      '"2","MYR","50","運輸交通","交通","20240201","現金","","Grab","","241130-沙巴","","UID-MYR","0900"',
      '"3","TWD","200","餐飲食品","晚餐","20240202","現金","","","","正常開銷","","UID-TWD","1900"',
    );
    const rows = parseCsvData(text);
    expect(rows).toHaveLength(3);
    expect(resolveExchangeRate('JPY').known).toBe(true);
    expect(resolveExchangeRate('MYR').known).toBe(true);

    const jpyTwd = convertAmountToTwd(rows[0]['金額'], rows[0]['幣別']);
    const myrTwd = convertAmountToTwd(rows[1]['金額'], rows[1]['幣別']);
    expect(jpyTwd).toBeGreaterThan(0);
    expect(myrTwd).toBeGreaterThan(0);

    const first = syncSnapshotByUid([], rows);
    expect(first.added).toBe(3);

    // 再次匯入同一快照：換算結果不變、ledger 無變動
    const preview = previewSnapshotDiff(first.records, rows);
    expect(hasSnapshotLedgerChanges(preview)).toBe(false);
    expect(convertAmountToTwd(
      first.records.find((r) => r.id === 'UID-JPY')!['金額'],
      first.records.find((r) => r.id === 'UID-JPY')!['幣別'],
    )).toBe(jpyTwd);
  });

  it('unknown currency does not block sync; TWD total excludes it', () => {
    const text = csv(
      '"1","XYZ","999","餐飲食品","午餐","20240115","現金","","","","正常開銷","","UID-XYZ","1200"',
      '"2","TWD","100","餐飲食品","晚餐","20240116","現金","","","","正常開銷","","UID-TWD","1900"',
    );
    const rows = parseCsvData(text);
    const synced = syncSnapshotByUid([], rows);
    expect(synced.added).toBe(2);
    expect(convertAmountToTwd('999', 'XYZ')).toBe(0);
    expect(convertAmountToTwd('100', 'TWD')).toBe(100);
  });
});
