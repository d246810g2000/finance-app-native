/** 資料品質複核指紋：資料變動後不得沿用舊 reviewed／ignored。 */

export function dataQualityFingerprint(
  recordIds: readonly string[],
  extras?: { count?: number; amountTwd?: number },
): string {
  const ids = [...recordIds]
    .map((id) => String(id || '').trim())
    .filter(Boolean)
    .sort();
  if (ids.length > 0) {
    return `ids:${ids.join('|')}`;
  }
  const count = Math.max(0, Math.round(extras?.count ?? 0));
  const amount = Math.round(extras?.amountTwd ?? 0);
  return `meta:${count}:${amount}`;
}
