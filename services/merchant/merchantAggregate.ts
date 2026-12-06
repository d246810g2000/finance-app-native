import type { RawRecord } from '../../types';
import { EXCHANGE_RATES } from '../../config/constants';
import { convertAmountToTwd } from '../core/parsing';
import type { RecordIndex } from '../core/recordIndex';
import { filterAndSortRecords } from '../ledger/aggregationService';
import { extractMerchantName, normalizeNoteLines } from './merchantParse';

export const shortenMerchantName = (name: string, maxLen = 18): string => {
  if (!name) return '';
  let s = name.trim();
  s = s
    .replace(/股份有限公司/g, '')
    .replace(/有限公司/g, '')
    .replace(/台灣分公司/g, '')
    .replace(/油品行銷事業部/g, '')
    .replace(/\s+/g, '')
    .trim();

  const gasStation = s.match(/(.+加油站)$/);
  if (gasStation && s.includes('中油')) {
    s = `中油${gasStation[1]}`;
  } else if (s.includes('統一超商')) {
    const branch = s.match(/統一超商.*?([^市縣區鄉鎮]{2,8}(?:分公司|門市|店))$/);
    s = branch ? `統一超商${branch[1]}` : '統一超商';
  } else if (s.includes('全家便利商店')) {
    const branch = s.match(/全家便利商店.*?([^市縣]{2,10}(?:分公司|店))$/);
    s = branch ? `全家${branch[1]}` : '全家';
  }

  if (s.length > maxLen) s = `${s.slice(0, maxLen - 1)}…`;
  return s || name.slice(0, maxLen);
};

export type MerchantAggregate = {
  name: string;
  shortName: string;
  total: number;
  count: number;
  avg: number;
};

export const aggregateMerchants = (
  rawRecords: RawRecord[],
  startDate: Date | null,
  endDate: Date | null,
  recordIndex?: RecordIndex,
): MerchantAggregate[] => {
  const filtered = filterAndSortRecords(rawRecords, startDate, endDate, recordIndex);
  const map: { [name: string]: { total: number; count: number } } = {};

  filtered.forEach((row) => {
    const pay = row['付款(轉出)'];
    const recv = row['收款(轉入)'];
    const cat = row['分類'] || row['主類別'] || '';
    if (!pay || recv) return;
    if (cat === 'SYSTEM' || cat === '代付' || cat === '轉帳') return;

    const name = extractMerchantName(row);
    if (!name || name.startsWith('發票號碼')) return;
    // 略過純分類後備
    if (/^(餐飲食品|居家生活|運輸交通|休閒娛樂|人情交際|其他|費用|醫療保健|汽機車|理財投資)-/.test(name)) return;

    const amount = Math.abs(convertAmountToTwd(row['金額'], row['幣別']));

    if (!map[name]) map[name] = { total: 0, count: 0 };
    map[name].total += amount;
    map[name].count += 1;
  });

  return Object.entries(map)
    .map(([name, v]) => ({
      name,
      shortName: shortenMerchantName(name),
      total: Math.round(v.total),
      count: v.count,
      avg: Math.round(v.total / v.count),
    }))
    .sort((a, b) => b.total - a.total);
};

export type InvoiceProduct = {
  name: string;
  unitPrice: number;
  qty: number;
  lineTotal: number;
};

export const parseInvoiceProducts = (notes: string): InvoiceProduct[] => {
  if (!notes) return [];
  const lines = normalizeNoteLines(notes);
  const products: InvoiceProduct[] = [];
  let afterMerchant = false;
  for (const line of lines) {
    if (line.startsWith('商家:') || line.startsWith('商家：')) {
      afterMerchant = true;
      continue;
    }
    if (line.startsWith('發票號碼:') || line.startsWith('發票號碼：')) {
      afterMerchant = false;
      continue;
    }
    if (!afterMerchant && !/\[NT\$/.test(line) && !/\sx\s/i.test(line)) continue;
    const regex = /(.*?)(?:\[NT\$(\-?\d+\.?\d*)\])?\s*x\s*(\d+\.?\d*)/i;
    const match = line.match(regex);
    if (!match) continue;
    const itemName = match[1].trim().replace(/^【.*?】/, '').trim();
    if (!itemName || itemName.length > 80) continue;
    const unitPrice = parseFloat(match[2]) || 0;
    const qty = parseFloat(match[3]) || 0;
    const lineTotal = Math.round(unitPrice * qty);
    if (lineTotal === 0 && unitPrice === 0) continue;
    products.push({ name: itemName, unitPrice, qty, lineTotal });
  }
  return products;
};

export type ProductAggregate = {
  name: string;
  total: number;
  count: number;
  avg: number;
};

export const aggregateInvoiceProducts = (
  rawRecords: RawRecord[],
  startDate: Date | null,
  endDate: Date | null,
  recordIndex?: RecordIndex,
): ProductAggregate[] => {
  const filtered = filterAndSortRecords(rawRecords, startDate, endDate, recordIndex);
  const map: { [name: string]: { total: number; count: number } } = {};

  filtered.forEach((row) => {
    const pay = row['付款(轉出)'];
    const recv = row['收款(轉入)'];
    if (!pay || recv) return;
    const cat = row['分類'] || '';
    if (cat === 'SYSTEM' || cat === '轉帳' || cat === '代付') return;

    const products = parseInvoiceProducts(row['備註'] || '');
    products.forEach((p) => {
      // 外幣發票少見：品項金額已是發票幣列，此處用列金額比例不處理；以 lineTotal 為準
      // 若幣別非 TWD，用匯率換算品項
      let line = Math.abs(p.lineTotal);
      const currency = row['幣別'];
      if (currency && currency !== 'TWD' && EXCHANGE_RATES[currency]) {
        line *= EXCHANGE_RATES[currency];
      }
      if (!map[p.name]) map[p.name] = { total: 0, count: 0 };
      map[p.name].total += line;
      map[p.name].count += 1;
    });
  });

  return Object.entries(map)
    .map(([name, v]) => ({
      name,
      total: Math.round(v.total),
      count: v.count,
      avg: Math.round(v.total / v.count),
    }))
    .sort((a, b) => b.total - a.total);
};
