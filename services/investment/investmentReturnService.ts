import type { StockPriceCache, StockPriceQuote } from './stockPriceService';
import {
  adjustQuoteForReturn,
  getDividendAdjustmentFactor,
  getQuoteOnOrBefore,
  hasDividendAdjustmentCoverage,
  isDividendEmbeddedInAdjustedPrices,
} from './stockPriceService';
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

export type PortfolioEstimateReason =
  | 'missing_start_price'
  | 'missing_end_price'
  | 'quality_issues';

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
  /** Holdings valued at cost because they lacked a boundary close. */
  unpricedStartCount: number;
  unpricedEndCount: number;
  /** FIFO issues (unmatched sells, cost mismatches) inside the period. */
  qualityIssueCount: number;
  /** Specific causes that make the return an estimate; issues predating the period do not count. */
  estimateReasons: PortfolioEstimateReason[];
  /**
   * True when a boundary had to fall back to cost or an in-period FIFO issue remains.
   * The UI must label the return as an estimate, never as a complete return.
   */
  estimated: boolean;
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

function previousYmd(ymd: string): string {
  const date = new Date(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8)) - 1,
  );
  return toYmd(date);
}

function collectQuotesOnOrBefore(
  trades: StockTrade[],
  priceCache: StockPriceCache | null | undefined,
  ymd: string,
): Record<string, StockPriceQuote> {
  const quotes: Record<string, StockPriceQuote> = {};
  if (!priceCache) return quotes;
  new Set(
    trades
      .map(trade => trade.symbol)
      .filter((symbol): symbol is string => Boolean(symbol)),
  ).forEach(symbol => {
    const quote = getQuoteOnOrBefore(priceCache, symbol, ymd);
    if (quote) quotes[symbol] = quote;
  });
  return quotes;
}

function valueHoldings(
  trades: StockTrade[],
  ymd: string,
  includeDate: boolean,
  quotes: Record<string, StockPriceQuote>,
): { value: number; unpricedCost: number; unpricedCount: number } {
  const scoped = trades.filter(trade => (
    trade.shares > 0 && (includeDate ? trade.date <= ymd : trade.date < ymd)
  ));
  if (scoped.length === 0) return { value: 0, unpricedCost: 0, unpricedCount: 0 };

  const portfolio = buildPortfolio(scoped, quotes);
  return portfolio.positions.reduce((totals, position) => {
    if (position.shares <= 0) return totals;
    if (position.marketValue === undefined) {
      totals.unpricedCost += position.totalCost;
      totals.unpricedCount += 1;
    }
    totals.value += position.marketValue ?? position.totalCost;
    return totals;
  }, { value: 0, unpricedCost: 0, unpricedCount: 0 });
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

  // The opening value is the last close *before* the period, so the first
  // day's move belongs to the period being measured.
  const endQuotes = collectQuotesOnOrBefore(input.trades, input.priceCache, endYmd);
  // Dividend-restored symbols are put on the period-end total-return basis.
  // Symbols without adjustment coverage stay on raw closes.
  const adjustmentAnchorBySymbol = new Map<string, string>();
  Object.entries(endQuotes).forEach(([symbol, quote]) => {
    if (hasDividendAdjustmentCoverage(input.priceCache, symbol)) {
      adjustmentAnchorBySymbol.set(symbol, quote.date);
    }
  });
  const rawStartQuotes = collectQuotesOnOrBefore(
    input.trades,
    input.priceCache,
    previousYmd(startYmd),
  );
  const startQuotes: Record<string, StockPriceQuote> = {};
  Object.entries(rawStartQuotes).forEach(([symbol, quote]) => {
    const anchor = adjustmentAnchorBySymbol.get(symbol);
    startQuotes[symbol] = anchor
      ? adjustQuoteForReturn(input.priceCache, symbol, quote, anchor)
      : quote;
  });

  const start = valueHoldings(input.trades, startYmd, false, startQuotes);
  const end = valueHoldings(input.trades, endYmd, true, endQuotes);
  const flowFactor = (symbol: string | undefined, date: string): number => {
    if (!symbol) return 1;
    const anchor = adjustmentAnchorBySymbol.get(symbol);
    if (!anchor) return 1;
    return getDividendAdjustmentFactor(input.priceCache, symbol, date, anchor);
  };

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
    const factor = flowFactor(trade.symbol, trade.date);
    if (trade.side === 'buy') {
      // Fee is cash out on top of the traded principal. Deflate flows that
      // predate an ex-date onto the period-end total-return basis.
      const contribution = (trade.amount + fee) * factor;
      buyFlows += contribution;
      weightedFlows += contribution * flowWeight(trade.date);
    } else {
      // Prefer the reconciled net cash (轉帳 + 投資收入 − 投資支出 − 手續費);
      // the note principal minus fee is only a fallback.
      const withdrawal = (trade.cashProceeds !== undefined
        ? trade.cashProceeds
        : trade.amount - fee) * factor;
      sellFlows += withdrawal;
      weightedFlows -= withdrawal * flowWeight(trade.date);
    }
  });

  (input.dividends || []).forEach(dividend => {
    if (!inPeriod(dividend.date)) return;
    const anchor = dividend.symbol
      ? adjustmentAnchorBySymbol.get(dividend.symbol)
      : undefined;
    // Adjusted closes already include the cash dividend; counting the payment
    // as a withdrawal again would double-count the return.
    if (anchor && isDividendEmbeddedInAdjustedPrices(
      input.priceCache,
      dividend.symbol,
      dividend.date,
    )) {
      return;
    }
    const amount = anchor && dividend.symbol
      ? dividend.amount * getDividendAdjustmentFactor(
        input.priceCache,
        dividend.symbol,
        dividend.date,
        anchor,
      )
      : dividend.amount;
    dividendFlows += amount;
    weightedFlows -= amount * flowWeight(dividend.date);
  });

  const netFlows = buyFlows - sellFlows - dividendFlows;
  const gain = end.value - start.value - netFlows;
  const denominator = start.value + weightedFlows;
  const periodTrades = input.trades.filter(trade => trade.date <= endYmd);
  const qualityIssueCount = periodTrades.length > 0
    ? buildPortfolio(periodTrades).qualityIssues
      .filter(issue => issue.date >= startYmd && issue.date <= endYmd)
      .length
    : 0;
  const estimateReasons: PortfolioEstimateReason[] = [];
  if (start.unpricedCount > 0) estimateReasons.push('missing_start_price');
  if (end.unpricedCount > 0) estimateReasons.push('missing_end_price');
  if (qualityIssueCount > 0) estimateReasons.push('quality_issues');
  const estimated = estimateReasons.length > 0;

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
    unpricedStartCount: start.unpricedCount,
    unpricedEndCount: end.unpricedCount,
    qualityIssueCount,
    estimateReasons,
    estimated,
  };
}
