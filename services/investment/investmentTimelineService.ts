import { StockTrade } from './stockTradeService';
import {
  getAdjustedQuoteOnOrBefore,
  type StockPriceCache,
  type StockPriceQuote,
} from './stockPriceService';

export type InvestmentAssetTimelineSource = 'close' | 'estimate' | 'missing';

export type InvestmentAssetTimelinePoint = {
  month: string;
  value: number;
  /**
   * How this month was valued:
   * - `close`: every holding used a real closing price.
   * - `estimate`: at least one holding used that month's last trade price.
   * - `missing`: at least one holding had no price and contributed zero.
   */
  source: InvestmentAssetTimelineSource;
};

function ymdToMonth(ymd: string): string | null {
  if (ymd.length < 6) return null;
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}`;
}

function dateToMonth(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function toLocalYmd(date: Date): string {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
}

/** Calendar month end as YYYYMMDD; quote lookup walks back over weekends/holidays. */
function monthEndYmd(month: string): string {
  const [yearText, monthText] = month.split('-');
  const year = Number(yearText);
  const monthIndex = Number(monthText);
  const day = new Date(year, monthIndex, 0).getDate();
  return `${year}${String(monthIndex).padStart(2, '0')}${String(day).padStart(2, '0')}`;
}

/** Group asset-timeline balances by symbol (falls back to name when symbol missing). */
function timelineStockKey(trade: StockTrade): string {
  return trade.symbol || `name:${trade.name}`;
}

function nextMonth(month: string): string {
  const [yearText, monthText] = month.split('-');
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;
  if (monthIndex === 11) return `${year + 1}-01`;
  return `${year}-${String(monthIndex + 2).padStart(2, '0')}`;
}

function compareTrades(left: StockTrade, right: StockTrade): number {
  return left.date.localeCompare(right.date)
    || (left.time || '').localeCompare(right.time || '')
    || (left.recordIndex ?? 0) - (right.recordIndex ?? 0)
    || left.lineNumber - right.lineNumber
    || left.id.localeCompare(right.id);
}

function tradeUnitPrice(trade: StockTrade): number | undefined {
  return trade.side === 'buy' ? trade.purchasePrice : trade.salePrice;
}

/**
 * Value each month's end-of-month share balance at that month's last close.
 *
 * - Trades after `throughDate` are excluded before balances are built.
 * - With a price cache, each month uses the last close on or before month end.
 * - Without a cache, older months fall back to the last trade price in that
 *   month; only the final month may use today's quote. This avoids silently
 *   revaluing history with the latest price.
 * - Account-level balances are clamped at zero because CSV exports may omit
 *   lots that existed before the export.
 */
export function computeInvestmentAssetTimeline(
  inputTrades: StockTrade[],
  quotes: Record<string, StockPriceQuote> = {},
  throughDate?: Date,
  priceCache?: StockPriceCache | null,
): InvestmentAssetTimelinePoint[] {
  const throughYmd = throughDate ? toLocalYmd(throughDate) : null;
  const trades = inputTrades
    .filter(trade => ymdToMonth(trade.date) !== null)
    .filter(trade => !throughYmd || trade.date <= throughYmd)
    .sort(compareTrades);
  if (trades.length === 0) return [];

  const tradesByMonth = new Map<string, StockTrade[]>();
  const months: string[] = [];
  trades.forEach(trade => {
    const month = ymdToMonth(trade.date)!;
    if (tradesByMonth.size === 0 || month.localeCompare(months[months.length - 1]) > 0) {
      months.push(month);
    }
    tradesByMonth.set(month, [...(tradesByMonth.get(month) || []), trade]);
  });

  const firstMonth = months[0];
  const tradeLastMonth = months[months.length - 1];
  const throughMonth = throughDate ? dateToMonth(throughDate) : null;
  const lastMonth = throughMonth && throughMonth.localeCompare(tradeLastMonth) > 0
    ? throughMonth
    : tradeLastMonth;
  const balances = new Map<string, { symbolKey: string; shares: number }>();
  const lastTradePrice = new Map<string, number>();
  const timeline: InvestmentAssetTimelinePoint[] = [];
  const adjustmentAnchorYmd = throughYmd || monthEndYmd(lastMonth);

  for (let month = firstMonth; month.localeCompare(lastMonth) <= 0; month = nextMonth(month)) {
    tradesByMonth.get(month)?.forEach(trade => {
      const symbolKey = timelineStockKey(trade);
      const groupKey = [trade.ownership, trade.account, symbolKey].join('¦');
      const balance = balances.get(groupKey) || { symbolKey, shares: 0 };
      balance.shares += trade.side === 'buy' ? trade.shares : -trade.shares;
      balances.set(groupKey, balance);

      const unitPrice = tradeUnitPrice(trade);
      if (unitPrice && unitPrice > 0) lastTradePrice.set(symbolKey, unitPrice);
    });

    balances.forEach(balance => {
      if (balance.shares < 0) balance.shares = 0;
    });

    const calendarMonthEnd = monthEndYmd(month);
    const ceiling = throughMonth === month && throughYmd && throughYmd < calendarMonthEnd
      ? throughYmd
      : calendarMonthEnd;

    let estimatedCount = 0;
    let missingCount = 0;
    const value = Array.from(balances.values()).reduce((sum, balance) => {
      if (balance.shares <= 0) return sum;

      const cached = priceCache
        ? getAdjustedQuoteOnOrBefore(
          priceCache,
          balance.symbolKey,
          ceiling,
          adjustmentAnchorYmd,
        )
        : undefined;
      // Legacy callers only pass the latest quote; never apply it to older months.
      const latest = !priceCache && month === lastMonth
        ? quotes[balance.symbolKey]
        : undefined;
      const fallback = lastTradePrice.get(balance.symbolKey);
      const price = cached?.close ?? latest?.close ?? fallback ?? 0;
      if (!(cached?.close ?? latest?.close)) {
        if (fallback) estimatedCount += 1;
        else missingCount += 1;
      }
      return sum + balance.shares * price;
    }, 0);

    timeline.push({
      month,
      value: Math.round(value),
      source: missingCount > 0 ? 'missing' : estimatedCount > 0 ? 'estimate' : 'close',
    });
  }

  return timeline;
}
