import type { CurrentHolding, PositionMover, StockPosition } from '../../services/investment/portfolioService';
import {
  buildCurrentHoldings,
  buildPortfolio,
} from '../../services/investment/portfolioService';
import type { StockTrade } from '../../services/investment/stockTradeService';
import {
  getTradingPointQuote,
  getFirstTradingYearQuote,
  getYearStartQuote,
  adjustQuoteForReturn,
  StockPriceCache,
} from '../../services/investment/stockPriceService';

export type InvestmentPerformancePeriodId = '1d' | '5d' | '20d' | 'ytd';

export interface InvestmentPerformancePeriod {
  id: InvestmentPerformancePeriodId;
  label: string;
}

export const INVESTMENT_PERFORMANCE_PERIODS: InvestmentPerformancePeriod[] = [
  { id: '1d', label: '近1日' },
  { id: '5d', label: '近5日' },
  { id: '20d', label: '近20日' },
  { id: 'ytd', label: '今年' },
];

export interface InvestmentPerformanceRow {
  id: string;
  name: string;
  symbol?: string;
  shares: number;
  /** Shares held at the baseline close; drives the period price change. */
  baselineShares?: number;
  currentPrice?: number;
  currentDate?: string;
  baselinePrice?: number;
  baselineDate?: string;
  changePercent?: number;
  marketValueChange?: number;
  currentMarketValue?: number;
}

export interface InvestmentPerformanceSummary {
  currentMarketValue: number;
  baselineMarketValue: number;
  marketValueChange: number;
  changePercent: number;
  availableCount: number;
  unavailableCount: number;
}

export interface InvestmentPerformanceViewModel {
  period: InvestmentPerformancePeriodId;
  periodLabel: string;
  rows: InvestmentPerformanceRow[];
  topRows: InvestmentPerformanceRow[];
  summary: InvestmentPerformanceSummary;
}

export type InvestmentHoldingSortId = 'pnl' | 'day' | 'market' | 'return';

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function signedDividend(numerator: number, denominator: number): number {
  return denominator > 0 ? (numerator / denominator) * 100 : 0;
}

function baselineQuote(
  cache: StockPriceCache,
  period: InvestmentPerformancePeriodId,
  symbol: string,
  today: Date,
) {
  if (period === 'ytd') {
    return getYearStartQuote(cache, symbol, today)
      ?? getFirstTradingYearQuote(cache, symbol, today);
  }
  const pointsAgo = period === '1d' ? 1 : period === '5d' ? 4 : 19;
  return getTradingPointQuote(cache, symbol, pointsAgo, today);
}

/** Build current holdings from trades up to a baseline close. */
function sharesAsOf(trades: StockTrade[], date: string): Map<string, number> {
  const holdings = buildCurrentHoldings(
    buildPortfolio(trades.filter(trade => trade.date <= date)).positions,
  );
  return new Map(holdings.map(holding => [holding.id, holding.shares]));
}

/** Compare current closes with an earlier trading point, using shares held at that point. */
export function buildInvestmentPerformanceViewModel(options: {
  holdings: CurrentHolding[];
  priceCache: StockPriceCache | null;
  period: InvestmentPerformancePeriodId;
  /** Full trade history; enables as-of share counts for periods with buys/sells. */
  trades?: StockTrade[];
  today?: Date;
  visibleCount?: number;
}): InvestmentPerformanceViewModel {
  const {
    holdings,
    priceCache,
    period,
    trades,
    today = new Date(),
    visibleCount = 4,
  } = options;
  const periodLabel = INVESTMENT_PERFORMANCE_PERIODS.find(item => item.id === period)?.label || '';
  const asOfCache = new Map<string, Map<string, number>>();
  const sharesAt = (date: string) => {
    const cached = asOfCache.get(date);
    if (cached) return cached;
    const map = sharesAsOf(trades || [], date);
    asOfCache.set(date, map);
    return map;
  };

  const rows: InvestmentPerformanceRow[] = holdings
    .filter(holding => holding.shares > 0)
    .map(holding => {
      if (!priceCache || !holding.symbol) {
        return {
          id: holding.id,
          name: holding.name,
          symbol: holding.symbol,
          shares: holding.shares,
        };
      }

      const current = getTradingPointQuote(priceCache, holding.symbol, 0, today);
      const baseline = baselineQuote(priceCache, period, holding.symbol, today);
      if (!current || !baseline) {
        return {
          id: holding.id,
          name: holding.name,
          symbol: holding.symbol,
          shares: holding.shares,
        };
      }

      const baselineShares = trades ? (sharesAt(baseline.date).get(holding.id) || 0) : holding.shares;
      const currentMarketValue = current.close * holding.shares;
      const adjustedBaseline = adjustQuoteForReturn(
        priceCache,
        holding.symbol,
        baseline,
        current.date,
      );
      const base = {
        id: holding.id,
        name: holding.name,
        symbol: holding.symbol,
        shares: holding.shares,
        baselineShares,
        currentPrice: current.close,
        currentDate: current.date,
        baselinePrice: adjustedBaseline.close,
        baselineDate: baseline.date,
        currentMarketValue: Math.round(currentMarketValue),
      };
      if (baselineShares <= 0) return base;

      const marketValueChange = (current.close - adjustedBaseline.close) * baselineShares;

      return {
        ...base,
        changePercent: round(signedDividend(marketValueChange, adjustedBaseline.close * baselineShares)),
        marketValueChange: Math.round(marketValueChange),
      };
    });

  const available = rows.filter(row => row.changePercent !== undefined);
  const baselineMarketValue = available.reduce(
    (sum, row) => sum + (row.baselinePrice || 0) * (row.baselineShares ?? row.shares),
    0,
  );
  // Like-for-like: value the baseline shares at today's close, not today's larger balance.
  const comparableCurrentValue = available.reduce(
    (sum, row) => sum + (row.currentPrice || 0) * (row.baselineShares ?? row.shares),
    0,
  );
  const marketValueChange = comparableCurrentValue - baselineMarketValue;

  const ranked = [...rows].sort((left, right) => {
    const leftValue = left.changePercent === undefined
      ? Number.NEGATIVE_INFINITY
      : Math.abs(left.changePercent);
    const rightValue = right.changePercent === undefined
      ? Number.NEGATIVE_INFINITY
      : Math.abs(right.changePercent);
    return rightValue - leftValue || left.name.localeCompare(right.name);
  });

  return {
    period,
    periodLabel,
    rows: ranked,
    topRows: ranked.slice(0, Math.max(visibleCount, 0)),
    summary: {
      currentMarketValue: Math.round(comparableCurrentValue),
      baselineMarketValue: Math.round(baselineMarketValue),
      marketValueChange: Math.round(marketValueChange),
      changePercent: round(signedDividend(marketValueChange, baselineMarketValue)),
      availableCount: available.length,
      unavailableCount: rows.length - available.length,
    },
  };
}

function sortValuedFirst<T extends { name: string }>(
  values: T[],
  read: (item: T) => number | undefined,
  direction: 'asc' | 'desc',
) {
  const valued = values.filter(item => read(item) !== undefined);
  const missing = values.filter(item => read(item) === undefined);
  const factor = direction === 'asc' ? 1 : -1;
  valued.sort((left, right) => factor * ((read(left) || 0) - (read(right) || 0)) || left.name.localeCompare(right.name));
  return [...valued, ...missing];
}

/** Sort account-level positions for the holdings drill-down. */
export function sortInvestmentPositions(
  positions: StockPosition[],
  moversById: Map<string, PositionMover>,
  sortId: InvestmentHoldingSortId,
  direction: 'asc' | 'desc',
): StockPosition[] {
  const positionKey = (position: StockPosition) => position.symbol || `name:${position.name}`;

  if (sortId === 'day') {
    const values = positions.map(position => ({
      position,
      name: position.name,
      dayChange: moversById.get(positionKey(position))?.change,
    }));
    return sortValuedFirst(values, item => item.dayChange, direction).map(item => item.position);
  }

  const readers: Record<Exclude<InvestmentHoldingSortId, 'day'>, (position: StockPosition) => number | undefined> = {
    pnl: position => position.unrealizedPnl,
    market: position => position.marketValue,
    return: position => position.unrealizedPnlPercent,
  };

  return sortValuedFirst(positions, readers[sortId], direction);
}
