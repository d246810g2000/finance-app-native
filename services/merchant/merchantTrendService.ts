/**
 * 商家趨勢：僅接受已套用 Health scope 的 TransformedRecord。
 * delta* 分母為前三個月「相同經過天數」平均，完整月平均只作文案。
 */
import type { TransformedRecord } from '../../types';
import { shiftMonth } from '../../utils/dateUtils';
import { expenseAbs, isExpense, recordDate } from '../health/financialHealthHelpers';
import { deltaFraction } from '../health/insightHelpers';
import {
  alignedElapsedWindow,
  comparisonElapsedDays,
  monthAnalysisWindow,
} from '../health/monthProgress';
import type { HealthInsight, InsightComparisonMode } from '../health/financialHealthTypes';
import { shortenMerchantName } from './merchantAggregate';
import { extractMerchantName } from './merchantParse';

const CATEGORY_FALLBACK =
  /^(餐飲食品|居家生活|運輸交通|休閒娛樂|人情交際|其他|費用|醫療保健|汽機車|理財投資)-/;

export type MerchantTrendRow = {
  name: string;
  shortName: string;
  monthSpend: number;
  monthCount: number;
  avgTicket: number;
  avgElapsedSpend: number;
  avgElapsedCount: number;
  avgElapsedTicket: number;
  avgFullMonthSpend: number;
  deltaSpendPct: number | null;
  deltaCountPct: number | null;
  deltaTicketPct: number | null;
  yearToDateSpend: number;
  lowConfidence: boolean;
  isNewMerchant: boolean;
  recordIds: string[];
  primaryDriver: 'count' | 'ticket' | 'mixed' | null;
};

function isValidMerchantName(name: string): boolean {
  if (!name || name.startsWith('發票號碼')) return false;
  if (CATEGORY_FALLBACK.test(name)) return false;
  return name.length >= 2;
}

function merchantKey(row: TransformedRecord): string | null {
  const fromField = (row['商家'] || '').trim();
  if (fromField && isValidMerchantName(fromField)) return fromField;
  // Transformed 列沒有完整 raw 備註時，商家欄應已由 transform 填好
  const rawLike = {
    '商家(公司)': row['商家'] || '',
    備註: '',
    分類: row['主類別'] || '',
    子分類: row['子類別'] || '',
  };
  const extracted = extractMerchantName(rawLike as never);
  if (extracted && isValidMerchantName(extracted)) return extracted;
  return null;
}

type Bucket = { spend: number; count: number; ids: string[] };

function emptyBucket(): Bucket {
  return { spend: 0, count: 0, ids: [] };
}

function accumulate(
  map: Map<string, Bucket>,
  rows: TransformedRecord[],
  start: Date,
  end: Date,
): void {
  const startMs = start.getTime();
  const endMs = end.getTime();
  for (const row of rows) {
    if (!isExpense(row)) continue;
    const main = row['主類別'] || '';
    if (main === 'SYSTEM' || main === '代付' || main === '轉帳') continue;
    const d = recordDate(row);
    if (isNaN(d.getTime())) continue;
    const t = d.getTime();
    if (t < startMs || t > endMs) continue;
    const name = merchantKey(row);
    if (!name) continue;
    let bucket = map.get(name);
    if (!bucket) {
      bucket = emptyBucket();
      map.set(name, bucket);
    }
    bucket.spend += expenseAbs(row);
    bucket.count += 1;
    const id = String(row.id || '').trim();
    if (id) bucket.ids.push(id);
  }
}

function fullMonthBounds(month: Date): { start: Date; end: Date } {
  return {
    start: new Date(month.getFullYear(), month.getMonth(), 1),
    end: new Date(month.getFullYear(), month.getMonth() + 1, 0, 23, 59, 59, 999),
  };
}

export function computeMerchantTrends(
  rows: TransformedRecord[],
  targetMonth: Date,
  asOf: Date,
  options?: { topN?: number },
): MerchantTrendRow[] {
  const analysis = monthAnalysisWindow(targetMonth, asOf);
  if (!analysis) return [];
  const { start, end, progress } = analysis;

  const monthMap = new Map<string, Bucket>();
  accumulate(monthMap, rows, start, end);

  const elapsedMaps: Map<string, Bucket>[] = [];
  const fullMaps: Map<string, Bucket>[] = [];
  for (let i = 1; i <= 3; i++) {
    const compare = shiftMonth(targetMonth, -i);
    const elapsedDays = comparisonElapsedDays(progress, compare);
    const elapsedWindow =
      progress.state === 'closed'
        ? fullMonthBounds(compare)
        : alignedElapsedWindow(compare, elapsedDays);
    const eMap = new Map<string, Bucket>();
    accumulate(eMap, rows, elapsedWindow.start, elapsedWindow.end);
    elapsedMaps.push(eMap);

    const full = fullMonthBounds(compare);
    const fMap = new Map<string, Bucket>();
    accumulate(fMap, rows, full.start, full.end);
    fullMaps.push(fMap);
  }

  const ytdStart = new Date(targetMonth.getFullYear(), 0, 1);
  const ytdMap = new Map<string, Bucket>();
  accumulate(ytdMap, rows, ytdStart, end);

  const names = new Set<string>([
    ...monthMap.keys(),
    ...elapsedMaps.flatMap((m) => [...m.keys()]),
  ]);

  const rowsOut: MerchantTrendRow[] = [];
  for (const name of names) {
    const month = monthMap.get(name) ?? emptyBucket();
    if (month.spend <= 0 && month.count <= 0) continue;

    let elapsedSpendSum = 0;
    let elapsedCountSum = 0;
    let monthsWithSpend = 0;
    let fullSpendSum = 0;
    const evidenceIds = [...month.ids];

    for (let i = 0; i < 3; i++) {
      const e = elapsedMaps[i].get(name);
      const f = fullMaps[i].get(name);
      if (e && e.spend > 0) {
        elapsedSpendSum += e.spend;
        elapsedCountSum += e.count;
        monthsWithSpend += 1;
        evidenceIds.push(...e.ids);
      }
      if (f) fullSpendSum += f.spend;
    }

    const avgElapsedSpend = monthsWithSpend > 0 ? elapsedSpendSum / monthsWithSpend : 0;
    const avgElapsedCount = monthsWithSpend > 0 ? elapsedCountSum / monthsWithSpend : 0;
    const avgElapsedTicket = avgElapsedCount > 0 ? avgElapsedSpend / avgElapsedCount : 0;
    const avgFullMonthSpend = fullSpendSum / 3;
    const avgTicket = month.count > 0 ? month.spend / month.count : 0;

    const isNewMerchant = monthsWithSpend === 0;
    const lowConfidence = monthsWithSpend < 2 || evidenceIds.length < 5;
    const deltaSpendPct = isNewMerchant || lowConfidence
      ? null
      : deltaFraction(month.spend, avgElapsedSpend);
    const deltaCountPct = isNewMerchant || lowConfidence || avgElapsedCount === 0
      ? null
      : deltaFraction(month.count, avgElapsedCount);
    const deltaTicketPct = isNewMerchant || lowConfidence || avgElapsedTicket === 0
      ? null
      : deltaFraction(avgTicket, avgElapsedTicket);

    let primaryDriver: MerchantTrendRow['primaryDriver'] = null;
    if (deltaCountPct != null && deltaTicketPct != null) {
      const dc = Math.abs(deltaCountPct);
      const dt = Math.abs(deltaTicketPct);
      if (dc > dt * 1.25) primaryDriver = 'count';
      else if (dt > dc * 1.25) primaryDriver = 'ticket';
      else primaryDriver = 'mixed';
    }

    rowsOut.push({
      name,
      shortName: shortenMerchantName(name),
      monthSpend: Math.round(month.spend),
      monthCount: month.count,
      avgTicket: Math.round(avgTicket),
      avgElapsedSpend: Math.round(avgElapsedSpend),
      avgElapsedCount: Math.round(avgElapsedCount * 10) / 10,
      avgElapsedTicket: Math.round(avgElapsedTicket),
      avgFullMonthSpend: Math.round(avgFullMonthSpend),
      deltaSpendPct,
      deltaCountPct,
      deltaTicketPct,
      yearToDateSpend: Math.round(ytdMap.get(name)?.spend ?? 0),
      lowConfidence,
      isNewMerchant,
      recordIds: [...new Set(evidenceIds)],
      primaryDriver,
    });
  }

  rowsOut.sort((a, b) => b.monthSpend - a.monthSpend);
  const topN = options?.topN ?? 40;
  return rowsOut.slice(0, topN);
}

export function merchantTrendsToInsights(
  trends: MerchantTrendRow[],
  scopeTag: string,
  comparisonLabel: string,
  comparisonMode: InsightComparisonMode,
): HealthInsight[] {
  const insights: HealthInsight[] = [];
  for (const row of trends) {
    if (row.isNewMerchant && row.monthSpend >= 500) {
      insights.push({
        id: `merchant-new-${row.name}`,
        kind: 'merchant_trend',
        severity: 'info',
        title: `${scopeTag}｜新出現的商家：${row.shortName}`,
        detail: `本月 $${row.monthSpend.toLocaleString()}（${comparisonLabel}）；歷史不足，不做成長率`,
        impactAmount: row.monthSpend,
        deltaPct: null,
        comparisonMode,
        comparisonLabel,
        subjectKey: row.name,
        recordIds: row.recordIds,
      });
      continue;
    }
    if (row.lowConfidence || row.deltaSpendPct == null) continue;
    if (row.deltaSpendPct < 0.3) continue;
    const absDelta = row.monthSpend - row.avgElapsedSpend;
    if (absDelta < 500) continue;

    const driver =
      row.primaryDriver === 'count'
        ? '主因偏消費次數增加'
        : row.primaryDriver === 'ticket'
          ? '主因偏客單價上升'
          : '次數與客單價皆有變化';

    insights.push({
      id: `merchant-trend-${row.name}`,
      kind: 'merchant_trend',
      severity: row.deltaSpendPct >= 0.5 ? 'danger' : 'warning',
      title: `${scopeTag}｜${row.shortName}消費上升`,
      detail: `較近三個月同期間均 +${(row.deltaSpendPct * 100).toFixed(0)}%（$${row.avgElapsedSpend.toLocaleString()} → $${row.monthSpend.toLocaleString()}）；完整月均約 $${row.avgFullMonthSpend.toLocaleString()}。${driver}`,
      impactAmount: absDelta,
      deltaPct: row.deltaSpendPct,
      comparisonMode,
      comparisonLabel,
      subjectKey: row.name,
      recordIds: row.recordIds,
    });
  }
  return insights;
}
