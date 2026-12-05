/**
 * 固定扣款偵測：AndroMoney Periodic 優先，商家＋金額節奏為輔。
 * 不依賴 financialHealthService，避免循環匯入。
 */
import type { RawRecord, TransformedRecord } from '../types';
import { parseFormattedDate } from '../utils/dateUtils';

export type RecurringSource = 'periodic' | 'inferred';

export type RecurringCharge = {
  id: string;
  merchant: string;
  amount: number;
  intervalDays: number;
  occurrences: number;
  lastDate: string;
  nextDate: string;
  source: RecurringSource;
  category: string;
  recordIds: string[];
  /** Periodic 結束日；超過就不再列入即將扣款。 */
  endDate?: string;
  unit?: PeriodicUnit;
  every?: number;
};

export type UpcomingPayment = {
  date: string;
  merchant: string;
  amount: number;
  chargeId: string;
  source: RecurringSource;
};

export type PeriodicUnit = 'day' | 'week' | 'month' | 'year';

export type ParsedPeriodic = {
  startYmd: string;
  endYmd: string | null;
  times: number | null;
  unit: PeriodicUnit;
  every: number;
};

const UNIT_BY_CODE: Record<string, PeriodicUnit> = {
  '1': 'day',
  '2': 'month',
  '3': 'year',
  '4': 'week',
};

const MIN_INFERRED_AMOUNT = 100;
const MIN_INFERRED_OCCURRENCES = 3;
const MIN_PERIODIC_OCCURRENCES = 2;
const INFERRED_AMOUNT_TOLERANCE = 0.15;

function recordDate(row: TransformedRecord | RawRecord): Date {
  return parseFormattedDate(String(row['日期'] || ''));
}

function addDays(d: Date, n: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  next.setDate(next.getDate() + n);
  return next;
}

function addMonths(d: Date, n: number): Date {
  const day = d.getDate();
  const next = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(day, lastDay));
  return next;
}

function addInterval(d: Date, unit: PeriodicUnit, every: number): Date {
  if (unit === 'day') return addDays(d, every);
  if (unit === 'week') return addDays(d, every * 7);
  if (unit === 'year') return new Date(d.getFullYear() + every, d.getMonth(), d.getDate());
  return addMonths(d, every);
}

function intervalDaysOf(unit: PeriodicUnit, every: number): number {
  if (unit === 'day') return every;
  if (unit === 'week') return every * 7;
  if (unit === 'year') return every * 365;
  return every * 30;
}

function formatYmd(d: Date): string {
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
}

function ymdDigits(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(0, 8) : null;
}

/** AndroMoney：`type|start|end|times|unit|every`；unit 1日 2月 3年 4週。 */
export function parsePeriodic(raw: unknown): ParsedPeriodic | null {
  if (typeof raw !== 'string' || !raw.includes('|')) return null;
  const parts = raw.split('|');
  if (parts.length < 6) return null;
  const startYmd = ymdDigits(parts[1]);
  if (!startYmd) return null;
  const unit = UNIT_BY_CODE[String(parts[4] || '').trim()];
  const every = Number.parseInt(String(parts[5] || '1'), 10);
  if (!unit || !Number.isFinite(every) || every <= 0) return null;
  const endDigits = ymdDigits(parts[2] || '');
  const timesRaw = String(parts[3] || '').trim();
  const times = timesRaw && timesRaw !== 'null' ? Number.parseInt(timesRaw, 10) : null;
  return {
    startYmd,
    endYmd: endDigits,
    times: times && Number.isFinite(times) ? times : null,
    unit,
    every,
  };
}

function rowId(row: TransformedRecord): string {
  return row.id != null ? String(row.id) : '';
}

function fallbackLabel(row: TransformedRecord): string {
  const merchant = (row['商家'] || '').trim();
  const category = (row['主類別'] || '').trim();
  const sub = (row['子類別'] || '').trim();
  const synthetic = category && sub ? `${category}-${sub}` : '';
  if (merchant && merchant !== synthetic) return merchant;
  if (sub) return sub;
  if (category) return category;
  return '週期扣款';
}

type Hit = {
  row: TransformedRecord;
  date: Date;
  amount: number;
  id: string;
};

function toHits(rows: TransformedRecord[]): Hit[] {
  const hits: Hit[] = [];
  for (const row of rows) {
    if (row['記錄類型'] !== '支出') continue;
    const date = recordDate(row);
    if (Number.isNaN(date.getTime())) continue;
    const amount = Math.abs(row['金額'] || 0);
    if (amount <= 0) continue;
    hits.push({
      row,
      date,
      amount,
      id: rowId(row),
    });
  }
  return hits;
}

function uniqueByDay(hits: Hit[]): Hit[] {
  const sorted = [...hits].sort((a, b) => a.date.getTime() - b.date.getTime());
  const unique: Hit[] = [];
  for (const hit of sorted) {
    const last = unique[unique.length - 1];
    if (last && daysBetween(last.date, hit.date) === 0) continue;
    unique.push(hit);
  }
  return unique;
}

function average(values: number[]): number {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function buildCharge(options: {
  id: string;
  label: string;
  hits: Hit[];
  intervalDays: number;
  nextDate: Date;
  source: RecurringSource;
  category: string;
  endDate?: string;
  unit?: PeriodicUnit;
  every?: number;
}): RecurringCharge {
  const last = options.hits[options.hits.length - 1];
  return {
    id: options.id,
    merchant: options.label,
    amount: Math.round(average(options.hits.map((hit) => hit.amount))),
    intervalDays: options.intervalDays,
    occurrences: options.hits.length,
    lastDate: formatYmd(last.date),
    nextDate: formatYmd(options.nextDate),
    source: options.source,
    category: options.category,
    recordIds: options.hits.map((hit) => hit.id).filter(Boolean),
    endDate: options.endDate,
    unit: options.unit,
    every: options.every,
  };
}

function rawAmount(raw: RawRecord): number {
  const parsed = Number.parseFloat(String(raw['金額'] ?? '').replace(/,/g, ''));
  return Number.isFinite(parsed) ? Math.abs(parsed) : 0;
}

function formatEndYmd(digits: string | null | undefined): string | undefined {
  if (!digits || digits.length < 8) return undefined;
  return `${digits.slice(0, 4)}/${digits.slice(4, 6)}/${digits.slice(6, 8)}`;
}

function claimKey(hit: Hit): string {
  return hit.id || `${formatYmd(hit.date)}:${Math.round(hit.amount)}`;
}

function detectPeriodicCharges(
  hits: Hit[],
  rawRecords: RawRecord[],
): { charges: RecurringCharge[]; claimed: Set<string> } {
  const groups = new Map<string, { parsed: ParsedPeriodic; raws: RawRecord[] }>();
  for (const raw of rawRecords) {
    const parsed = parsePeriodic(raw['Periodic']);
    if (!parsed) continue;
    const key = `periodic:${String(raw['Periodic'] || '').trim()}`;
    const existing = groups.get(key);
    if (existing) existing.raws.push(raw);
    else groups.set(key, { parsed, raws: [raw] });
  }

  const hitsById = new Map<string, Hit>();
  for (const hit of hits) {
    if (hit.id) hitsById.set(hit.id, hit);
  }

  const charges: RecurringCharge[] = [];
  const claimed = new Set<string>();

  for (const [key, group] of groups) {
    const matched = new Map<string, Hit>();
    for (const raw of group.raws) {
      const rawId = raw.id != null ? String(raw.id) : '';
      const byId = rawId ? hitsById.get(rawId) : undefined;
      if (byId) {
        matched.set(claimKey(byId), byId);
        continue;
      }
      const date = recordDate(raw);
      if (Number.isNaN(date.getTime())) continue;
      const ymd = formatYmd(date);
      const amount = rawAmount(raw);
      const byDate = hits.find((hit) => (
        formatYmd(hit.date) === ymd && Math.abs(hit.amount - amount) <= 1
      ));
      if (byDate) matched.set(claimKey(byDate), byDate);
    }

    const unique = uniqueByDay([...matched.values()]);
    if (unique.length < MIN_PERIODIC_OCCURRENCES) continue;
    unique.forEach((hit) => claimed.add(claimKey(hit)));

    const last = unique[unique.length - 1];
    const timesExhausted = group.parsed.times != null && unique.length >= group.parsed.times;
    const next = addInterval(last.date, group.parsed.unit, group.parsed.every);
    const label = unique
      .map((hit) => fallbackLabel(hit.row))
      .find((name) => name && name !== '週期扣款') ?? fallbackLabel(last.row);
    charges.push(buildCharge({
      id: key,
      label,
      hits: unique,
      intervalDays: intervalDaysOf(group.parsed.unit, group.parsed.every),
      nextDate: next,
      source: 'periodic',
      category: last.row['主類別'] || '',
      endDate: timesExhausted ? formatYmd(last.date) : formatEndYmd(group.parsed.endYmd),
      unit: group.parsed.unit,
      every: group.parsed.every,
    }));
  }
  return { charges, claimed };
}

function detectInferredCharges(hits: Hit[], claimed: Set<string>): RecurringCharge[] {
  const newest = hits.reduce<Date | null>((latest, hit) => (
    !latest || hit.date > latest ? hit.date : latest
  ), null);
  const cutoff = newest
    ? new Date(newest.getFullYear(), newest.getMonth() - 23, 1)
    : null;

  const byMerchant = new Map<string, Hit[]>();
  for (const hit of hits) {
    if (claimed.has(claimKey(hit))) continue;
    if (cutoff && hit.date < cutoff) continue;
    if (hit.amount < MIN_INFERRED_AMOUNT) continue;
    const merchant = fallbackLabel(hit.row);
    if (merchant.length < 2) continue;
    const list = byMerchant.get(merchant);
    if (list) list.push(hit);
    else byMerchant.set(merchant, [hit]);
  }

  const charges: RecurringCharge[] = [];
  for (const [merchant, merchantHits] of byMerchant) {
    const unique = uniqueByDay(merchantHits);
    if (unique.length < MIN_INFERRED_OCCURRENCES) continue;
    const median = [...unique].sort((a, b) => a.amount - b.amount)[Math.floor(unique.length / 2)].amount;
    const clustered = unique.filter((hit) => (
      Math.abs(hit.amount - median) <= Math.max(median * INFERRED_AMOUNT_TOLERANCE, 30)
    ));
    if (clustered.length < MIN_INFERRED_OCCURRENCES) continue;

    const intervals: number[] = [];
    for (let i = 1; i < clustered.length; i += 1) {
      intervals.push(daysBetween(clustered[i - 1].date, clustered[i].date));
    }
    const avgInterval = average(intervals);
    const isMonthly = avgInterval >= 25 && avgInterval <= 40;
    const isWeekly = avgInterval >= 6 && avgInterval <= 9;
    if (!isMonthly && !isWeekly) continue;
    const slack = isWeekly ? 3 : 8;
    if (!intervals.every((interval) => Math.abs(interval - avgInterval) <= slack)) continue;

    const last = clustered[clustered.length - 1];
    const intervalDays = Math.round(avgInterval);
    charges.push(buildCharge({
      id: `inferred:${merchant}::${Math.round(median)}`,
      label: merchant,
      hits: clustered,
      intervalDays,
      nextDate: addDays(last.date, intervalDays),
      source: 'inferred',
      category: last.row['主類別'] || '',
    }));
  }
  return charges;
}

/**
 * `expenseRows` 應已套用健檢範圍（個人／共享／分帳）。
 * `rawRecords` 用來讀 Periodic。
 */
export function detectRecurringChargesFromRows(
  rawRecords: RawRecord[],
  expenseRows: TransformedRecord[],
): RecurringCharge[] {
  const hits = toHits(expenseRows);
  const { charges: periodic, claimed } = detectPeriodicCharges(hits, rawRecords);
  const inferred = detectInferredCharges(hits, claimed);
  return [...periodic, ...inferred].sort((a, b) => b.amount - a.amount);
}

/** 給畫面與下鑽副標用：每月／每週，或 Periodic 的每 N 個月。 */
export function formatRecurringCadence(charge: Pick<RecurringCharge, 'intervalDays' | 'unit' | 'every'>): string {
  if (charge.unit && charge.every) {
    if (charge.every === 1) {
      if (charge.unit === 'month') return '每月';
      if (charge.unit === 'week') return '每週';
      if (charge.unit === 'year') return '每年';
      return '每天';
    }
    const unit = { day: '天', week: '週', month: '個月', year: '年' }[charge.unit];
    return `每 ${charge.every} ${unit}`;
  }
  if (charge.intervalDays >= 350) return '每年';
  if (charge.intervalDays >= 25 && charge.intervalDays <= 40) return '每月';
  if (charge.intervalDays >= 6 && charge.intervalDays <= 9) return '每週';
  return `每 ${charge.intervalDays} 天`;
}

export function getUpcomingPayments(
  charges: RecurringCharge[],
  fromDate: Date = new Date(),
  withinDays = 45,
): UpcomingPayment[] {
  const end = addDays(fromDate, withinDays);
  const from = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());

  return charges
    .map((charge) => {
      let next = parseFormattedDate(charge.nextDate);
      if (Number.isNaN(next.getTime())) return null;
      const seriesEnd = charge.endDate ? parseFormattedDate(charge.endDate) : null;
      while (!Number.isNaN(next.getTime()) && next < from) {
        next = charge.unit && charge.every
          ? addInterval(next, charge.unit, charge.every)
          : addDays(next, charge.intervalDays);
      }
      if (seriesEnd && !Number.isNaN(seriesEnd.getTime()) && next > seriesEnd) return null;
      if (Number.isNaN(next.getTime()) || next < from || next > end) return null;
      return {
        date: formatYmd(next),
        merchant: charge.merchant,
        amount: charge.amount,
        chargeId: charge.id,
        source: charge.source,
      };
    })
    .filter((item): item is UpcomingPayment => item !== null)
    .sort((a, b) => parseFormattedDate(a.date).getTime() - parseFormattedDate(b.date).getTime());
}
