/** 對帳 Stack 路徑。 */
export function reconciliationPath(cardName: string): string {
  return `/reconciliation/${encodeURIComponent(cardName)}`;
}
