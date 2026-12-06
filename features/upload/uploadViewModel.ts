export type ImportMode = 'merge' | 'replace';

/** 無既有資料時強制 replace，避免空庫走 merge */
export function resolveImportMode(
  hasExistingData: boolean,
  selectedMode: ImportMode,
): ImportMode {
  return hasExistingData ? selectedMode : 'replace';
}

export function buildImportSuccessSummary(input: {
  importedCount: number;
  skippedSystem: number;
  unmappedAccounts: string[];
  mergeAdded?: number;
  mergeUpdated?: number;
  mergeDeleted?: number;
}): string {
  const parts = [`匯入 ${input.importedCount} 筆`];
  if (input.skippedSystem > 0) parts.push(`略過 SYSTEM ${input.skippedSystem}`);
  if (input.mergeAdded != null || input.mergeUpdated != null || input.mergeDeleted != null) {
    const added = input.mergeAdded ?? 0;
    const updated = input.mergeUpdated ?? 0;
    const deleted = input.mergeDeleted ?? 0;
    parts.push(`合併 +${added} / ~${updated} / -${deleted}`);
  }
  if (input.unmappedAccounts.length > 0) {
    parts.push(`未對應帳戶 ${input.unmappedAccounts.length}`);
  }
  return parts.join(' · ');
}
