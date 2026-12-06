import type { SnapshotDiffPreview } from '../../services/records/csvImportService';
import { hasSnapshotLedgerChanges } from '../../services/records/csvImportService';

export function buildImportSuccessSummary(input: {
  importedCount: number;
  skippedSystem: number;
  unmappedAccounts: string[];
  added?: number;
  updated?: number;
  unchanged?: number;
  removed?: number;
}): string {
  const parts = [`同步 ${input.importedCount} 筆`];
  if (input.skippedSystem > 0) {
    parts.push(`SYSTEM ${input.skippedSystem} 筆不納入財務分析`);
  }
  if (
    input.added != null ||
    input.updated != null ||
    input.unchanged != null ||
    input.removed != null
  ) {
    const added = input.added ?? 0;
    const updated = input.updated ?? 0;
    const unchanged = input.unchanged ?? 0;
    const removed = input.removed ?? 0;
    parts.push(`差分 +${added} / ~${updated} / =${unchanged} / -${removed}`);
  }
  if (input.unmappedAccounts.length > 0) {
    parts.push(`未對應帳戶 ${input.unmappedAccounts.length}`);
  }
  return parts.join(' · ');
}

export function formatSnapshotDiffSummary(preview: SnapshotDiffPreview): string {
  return [
    `新增 ${preview.added}`,
    `更新 ${preview.updated}`,
    `未變 ${preview.unchanged}`,
    `刪除 ${preview.removed}`,
  ].join('　·　');
}

/** 刪除比例高時視為可能不完整 CSV（仍允許確認後同步） */
export function isLargeDeletionRisk(
  preview: SnapshotDiffPreview,
  localCount: number,
): boolean {
  return (
    preview.removed > 0
    && localCount >= 20
    && preview.removedRatio >= 0.3
  );
}

export function buildSnapshotConfirmCopy(
  preview: SnapshotDiffPreview,
  localCount: number,
): { title: string; message: string; needsConfirm: boolean; isNoop: boolean } {
  const summary = formatSnapshotDiffSummary(preview);
  if (!hasSnapshotLedgerChanges(preview)) {
    return {
      title: '無需同步',
      message: `與本機資料相同（${summary}）。不會寫入 SQLite。`,
      needsConfirm: false,
      isNoop: true,
    };
  }

  if (preview.removed > 0) {
    const risk = isLargeDeletionRisk(preview, localCount);
    const pct = Math.round(preview.removedRatio * 100);
    return {
      title: risk ? '警告：大量刪除' : '確認刪除同步',
      message: [
        summary,
        `將自本機移除 ${preview.removed} 筆 CSV 沒有的交易（對帳狀態一併刪除）。`,
        risk
          ? `約佔本機 ${pct}%——請確認這是完整歷史 AndroMoney 匯出，而非部分檔案。`
          : '本機 isReconciled 會保留在仍存在的交易上。',
      ].join('\n'),
      needsConfirm: true,
      isNoop: false,
    };
  }

  return {
    title: '確認同步',
    message: `${summary}\n將依 UID 套用新增／更新，並保留本機對帳狀態。`,
    needsConfirm: true,
    isNoop: false,
  };
}
