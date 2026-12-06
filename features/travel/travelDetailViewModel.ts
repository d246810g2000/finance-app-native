import { CATEGORY_COLORS } from '../../theme';
import type { TransformedRecord } from '../../types';
import type { TravelProject } from '../../services/travel/travelAggregate';

export type TravelDetailView =
  | { mode: 'overview' }
  | { mode: 'day'; date: string }
  | { mode: 'allList' };

export function buildCategoryBreakdown(records: TransformedRecord[]) {
  const catMap: Record<string, number> = {};
  records.forEach((r) => {
    const cat = r['主類別'] || '其他';
    catMap[cat] = (catMap[cat] || 0) + Math.abs(r['金額']);
  });
  return Object.entries(catMap)
    .map(([category, amount]) => ({ category, amount: Math.round(amount) }))
    .sort((a, b) => b.amount - a.amount);
}

export type TravelDayGroup = {
  date: string;
  total: number;
  records: TransformedRecord[];
};

export type TravelCategoryPieSlice = TravelProject['categoryBreakdown'][number] & {
  color: string;
  pct: number;
  value: number;
};

/** 有消費的日期（升序）。 */
export function buildTravelSpendingDates(records: TransformedRecord[]): string[] {
  const set = new Set(records.map((r) => r['日期']).filter(Boolean));
  return Array.from(set).sort();
}

/** 各日總支出（絕對值合計）。 */
export function buildTravelDayTotals(records: TransformedRecord[]): Map<string, number> {
  const map = new Map<string, number>();
  records.forEach((r) => {
    const d = r['日期'];
    if (!d) return;
    map.set(d, (map.get(d) || 0) + Math.abs(r['金額']));
  });
  return map;
}

export function findTravelPeakDay(
  dayTotals: Map<string, number>,
): { date: string; amount: number } | null {
  let bestDate = '';
  let bestAmount = 0;
  dayTotals.forEach((amount, date) => {
    if (amount > bestAmount) {
      bestAmount = amount;
      bestDate = date;
    }
  });
  return bestDate ? { date: bestDate, amount: Math.round(bestAmount) } : null;
}

export function buildTravelDayRecords(
  records: TransformedRecord[],
  date: string,
): TransformedRecord[] {
  return [...records]
    .filter((r) => r['日期'] === date)
    .sort((a, b) => Math.abs(b['金額']) - Math.abs(a['金額']));
}

export function sumTravelRecords(records: TransformedRecord[]): number {
  return records.reduce((sum, r) => sum + Math.abs(r['金額']), 0);
}

/** 全部明細：依日期分組，組內依金額降序。 */
export function buildTravelAllListGroups(records: TransformedRecord[]): TravelDayGroup[] {
  const byDate = new Map<string, TransformedRecord[]>();
  records.forEach((r) => {
    const d = r['日期'] || '';
    if (!byDate.has(d)) byDate.set(d, []);
    byDate.get(d)!.push(r);
  });

  return Array.from(byDate.keys())
    .sort()
    .map((date) => {
      const dayRecords = [...(byDate.get(date) || [])].sort(
        (a, b) => Math.abs(b['金額']) - Math.abs(a['金額']),
      );
      const total = Math.round(sumTravelRecords(dayRecords));
      return { date, total, records: dayRecords };
    });
}

export function buildTravelCategoryPie(
  breakdown: TravelProject['categoryBreakdown'],
): TravelCategoryPieSlice[] {
  const total = breakdown.reduce((s, c) => s + c.amount, 0);
  return breakdown.map((c, i) => ({
    ...c,
    color: CATEGORY_COLORS[i % CATEGORY_COLORS.length] as string,
    pct: total > 0 ? Math.round((c.amount / total) * 100) : 0,
    value: c.amount,
  }));
}

export function buildTravelTopExpenses(
  records: TransformedRecord[],
  limit = 5,
): TransformedRecord[] {
  return [...records]
    .sort((a, b) => Math.abs(b['金額']) - Math.abs(a['金額']))
    .slice(0, limit);
}

/** 單日檢視用的彙總。 */
export function buildTravelDayViewModel(records: TransformedRecord[], date: string) {
  const dayRecords = buildTravelDayRecords(records, date);
  return {
    dayRecords,
    dayTotal: sumTravelRecords(dayRecords),
    dayCategories: buildCategoryBreakdown(dayRecords),
  };
}
