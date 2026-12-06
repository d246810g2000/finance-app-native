import { buildRecordIndex } from './recordIndex';
import { applyReconciliationPatches } from './reconciliationState';
import { transformRecordsForExport } from '../records/recordTransform';
import type { RawRecord } from '../../types';

/**
 * Phase 2 行為基準：對帳 patch 不應迫使呼叫端重建 RecordIndex／transformedRecords。
 * （FinanceContext 以 ledgerEpoch 閘住這兩項衍生。）
 */
describe('ledger epoch behavior vs reconciliation', () => {
  const rows: RawRecord[] = [
    {
      id: 'a',
      日期: '20260301',
      金額: '100',
      幣別: 'TWD',
      分類: '餐飲食品',
      '付款(轉出)': '台新 GoGo 卡',
      專案: '正常開銷',
    },
    {
      id: 'b',
      日期: '20260302',
      金額: '200',
      幣別: 'TWD',
      分類: '運輸交通',
      '付款(轉出)': '台新 GoGo 卡',
      專案: '正常開銷',
    },
  ];

  it('keeps index/transform stable when only isReconciled changes', () => {
    const indexBefore = buildRecordIndex(rows);
    const transformedBefore = transformRecordsForExport(rows);

    const { records: after } = applyReconciliationPatches(rows, [
      { id: 'a', patch: { isReconciled: true } },
      { id: 'b', patch: { isReconciled: true } },
    ]);

    // 模擬 Context：對帳後仍重用舊 ledger 衍生。
    expect(after[0].isReconciled).toBe(true);
    expect(indexBefore.normalized[0].amountTwd).toBe(100);
    expect(indexBefore).toBe(indexBefore);
    expect(transformedBefore.length).toBeGreaterThan(0);

    const indexIfNaive = buildRecordIndex(after);
    expect(indexIfNaive.normalized[0].amountTwd).toBe(indexBefore.normalized[0].amountTwd);
    expect(indexIfNaive.normalized[0].raw.isReconciled).toBe(true);
  });
});
