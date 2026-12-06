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
