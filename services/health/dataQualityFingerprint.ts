/**
 * 資料品質複核指紋：ID＋關鍵欄位內容摘要。
 * 新增／修改金額等都會變；prefs 只存短 hash，不存長 ID 串。
 */
import type { RawRecord } from '../../types';

function fnv1aHex(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function recordContentKey(record: RawRecord): string {
  const id = String(record.id || record.uid || '').trim();
  const date = String(record['日期'] || '').trim();
  const amount = String(record['金額'] || '').trim();
  const currency = String(record['幣別'] || '').trim();
  const category = String(record['分類'] || '').trim();
  const sub = String(record['子分類'] || '').trim();
  const project = String(record['專案'] || '').trim();
  const pay = String(record['付款(轉出)'] || '').trim();
  const recv = String(record['收款(轉入)'] || '').trim();
  // 複核規則會看時間／商家／備註（缺時間、商家空白、備註抽商家）
  const time = String(record['時間'] || '').trim();
  const merchant = String(record['商家(公司)'] || '').trim();
  const note = String(record['備註'] || '').trim();
  return [id, date, amount, currency, category, sub, project, pay, recv, time, merchant, note].join('\u001f');
}

/**
 * @param records 參與指紋的交易（優先）
 * @param recordIds 僅有 ID 時的後備（無內容則只 hash ids）
 * @param extras 無交易時的 meta（info hint）
 */
export function dataQualityFingerprint(
  recordIds: readonly string[] = [],
  extras?: { count?: number; amountTwd?: number },
  records?: readonly RawRecord[],
): string {
  if (records && records.length > 0) {
    const keys = records.map(recordContentKey).sort();
    return `v2:${fnv1aHex(keys.join('\u001e'))}`;
  }
  const ids = [...recordIds]
    .map((id) => String(id || '').trim())
    .filter(Boolean)
    .sort();
  if (ids.length > 0) {
    return `v2:${fnv1aHex(`ids:${ids.join('|')}`)}`;
  }
  const count = Math.max(0, Math.round(extras?.count ?? 0));
  const amount = Math.round(extras?.amountTwd ?? 0);
  return `v2:${fnv1aHex(`meta:${count}:${amount}`)}`;
}
