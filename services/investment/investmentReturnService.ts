import type { StockPriceCache, StockPriceQuote } from './stockPriceService';
import { getQuoteOnOrBefore } from './stockPriceService';
import { buildPortfolio } from './portfolioService';
import type { StockTrade } from './stockTradeService';
import type { StockDividend } from './stockTradeService';

export interface PortfolioPeriodReturnInput {
  trades: StockTrade[];
  dividends?: StockDividend[];
  priceCache?: StockPriceCache | null;
  startDate: Date;
  endDate: Date;
  /** Deterministic clock; the period is clamped to this date when endDate is in the future. */
  today?: Date;
}

export interface PortfolioPeriodReturn {
  /** Holdings at the start of the period, valued at the last close on or before startDate. */
  startValue: number;
  /** Holdings at the effective end date, valued the same way. */
  endValue: number;
  /** Buys are contributions (+), sells and dividends are withdrawals (−). */
  netFlows: number;
  /** Net flows weighted by the share of the period still invested (Modified Dietz). */
  weightedFlows: number;
  buyFlows: number;
  sellFlows: number;
  dividendFlows: number;
  /** endValue − startValue − netFlows. */
  gain: number;
  /** Modified Dietz return in percent; undefined when the denominator is zero. */
  returnPercent?: number;
  startDate: string;
  endDate: string;
  days: number;
  /** Cost carried for holdings without a close at each boundary. */
  unpricedStartCost: number;
  unpricedEndCost: number;
}

const DAY_MS = 86_400_000;

function toYmd(date: Date): string {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function round(value: number): number {
  return Math.round(value);
}

function roundReturn(value: number): number {
  return Math.round(value * 100) / 100;
}

function valueHoldings(
  trades: StockTrade[],
  priceCache: StockPriceCache | null | undefined,
  ymd: string,
  includeDate = true,
): { value: number; unpricedCost: number } {
  const scoped = trades.filter(trade => (
    trade.shares > 0 && (includeDate ? trade.date <= ymd : trade.date < ymd)
  ));
  if (scoped.length === 0) return { value: 0, unpricedCost: 0 };

  const quotes: Record<string, StockPriceQuote> = {};
  new Set(
    scoped
      .map(trade => trade.symbol)
      .filter((symbol): symbol is string => Boolean(symbol)),
  ).forEach(symbol => {
    const quote = priceCache ? getQuoteOnOrBefore(priceCache, symbol, ymd) : undefined;
    if (quote) quotes[symbol] = quote;
  });

  const portfolio = buildPortfolio(scoped, quotes);
  return portfolio.positions.reduce((totals, position) => {
    if (position.shares <= 0) return totals;
    if (position.marketValue === undefined) {
      totals.unpricedCost += position.totalCost;
    }
    totals.value += position.marketValue ?? position.totalCost;
    return totals;
  }, { value: 0, unpricedCost: 0 });
}

/**
 * Modified Dietz period return for the securities portfolio.
 *
 * Buys enter as contributions and sells/dividends leave as withdrawals. Flows are
 * weighted by the portion of the period they were invested, so a mid-month buy
 * cannot inflate the return denominator. Values use month-agnostic quote lookups:
 * the last close on or before each boundary, with cost as the unpriced fallback.
 */
export function computePortfolioPeriodReturn(
  input: PortfolioPeriodReturnInput,
): PortfolioPeriodReturn {
  const today = input.today || new Date();
  const effectiveEnd = input.endDate.getTime() > today.getTime() ? today : input.endDate;
  const startYmd = toYmd(input.startDate);
  const endYmd = toYmd(effectiveEnd);
  const startTime = startOfDay(input.startDate);
  const endTime = startOfDay(effectiveEnd);
  const days = Math.max(0, Math.round((endTime - startTime) / DAY_MS));

  const start = valueHoldings(input.trades, input.priceCache, startYmd, false);
  const end = valueHoldings(input.trades, input.priceCache, endYmd);

  const inPeriod = (date: string) => date >= startYmd && date <= endYmd;
  const flowWeight = (date: string) => {
    if (days <= 0) return 1;
    const flowTime = new Date(
      Number(date.slice(0, 4)),
      Number(date.slice(4, 6)) - 1,
      Number(date.slice(6, 8)),
    ).getTime();
    const elapsed = Math.round((flowTime - startTime) / DAY_MS);
    return Math.min(1, Math.max(0, (days - elapsed) / days));
  };

  let buyFlows = 0;
  let sellFlows = 0;
  let dividendFlows = 0;
  let weightedFlows = 0;

  input.trades.forEach(trade => {
    if (!inPeriod(trade.date)) return;
    const fee = trade.fee || 0;
    if (trade.side === 'buy') {
      // Fee is cash out on top of the traded principal.
      const contribution = trade.amount + fee;
      buyFlows += contribution;
      weightedFlows += contribution * flowWeight(trade.date);
    } else {
      // Fee and tax are deducted from the sale proceeds before cash lands.
      const withdrawal = trade.amount - fee;
      sellFlows += withdrawal;
      weightedFlows -= withdrawal * flowWeight(trade.date);
    }
  });

  (input.dividends || []).forEach(dividend => {
    if (!inPeriod(dividend.date)) return;
    dividendFlows += dividend.amount;
    weightedFlows -= dividend.amount * flowWeight(dividend.date);
  });

  const netFlows = buyFlows - sellFlows - dividendFlows;
  const gain = end.value - start.value - netFlows;
  const denominator = start.value + weightedFlows;

  return {
    startValue: round(start.value),
    endValue: round(end.value),
    netFlows: round(netFlows),
    weightedFlows: round(weightedFlows),
    buyFlows: round(buyFlows),
    sellFlows: round(sellFlows),
    dividendFlows: round(dividendFlows),
    gain: round(gain),
    returnPercent: denominator > 0 ? roundReturn((gain / denominator) * 100) : undefined,
    startDate: startYmd,
    endDate: endYmd,
    days,
    unpricedStartCost: round(start.unpricedCost),
    unpricedEndCost: round(end.unpricedCost),
  };
}
