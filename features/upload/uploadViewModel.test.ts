import {
  buildImportSuccessSummary,
  formatSnapshotDiffSummary,
  isLargeDeletionRisk,
  buildSnapshotConfirmCopy,
} from './uploadViewModel';
import type { SnapshotDiffPreview } from '../../services/records/csvImportService';

function preview(partial: Partial<SnapshotDiffPreview>): SnapshotDiffPreview {
  return {
    added: 0,
    updated: 0,
    unchanged: 0,
    removed: 0,
    removedIds: [],
    removedRatio: 0,
    ...partial,
  };
}

describe('uploadViewModel', () => {
  it('buildImportSuccessSummary describes snapshot diff', () => {
    const text = buildImportSuccessSummary({
      importedCount: 10,
      skippedSystem: 2,
      unmappedAccounts: ['未知卡'],
      added: 3,
      updated: 5,
      unchanged: 1,
      removed: 1,
    });
    expect(text).toContain('同步 10 筆');
    expect(text).toContain('SYSTEM 2 筆不納入財務分析');
    expect(text).toContain('差分 +3 / ~5 / =1 / -1');
    expect(text).toContain('未對應帳戶 1');
  });

  it('flags large deletion risk and noop copy', () => {
    expect(formatSnapshotDiffSummary(preview({ added: 1, removed: 2 }))).toContain('刪除 2');
    expect(
      isLargeDeletionRisk(
        preview({ removed: 40, removedRatio: 0.4, removedIds: [] }),
        100,
      ),
    ).toBe(true);
    expect(
      isLargeDeletionRisk(
        preview({ removed: 2, removedRatio: 0.02 }),
        100,
      ),
    ).toBe(false);

    const noop = buildSnapshotConfirmCopy(preview({ unchanged: 10 }), 10);
    expect(noop.isNoop).toBe(true);
    expect(noop.needsConfirm).toBe(false);

    const del = buildSnapshotConfirmCopy(
      preview({ removed: 50, removedRatio: 0.5, updated: 1 }),
      100,
    );
    expect(del.title).toContain('大量刪除');
    expect(del.needsConfirm).toBe(true);
  });
});
