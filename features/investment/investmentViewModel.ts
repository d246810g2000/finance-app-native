import type { RawRecord } from '../../types';
import {
  deriveStockData,
  StockNoteIssue,
  StockOwnership,
  StockTrade,
  withResolvedDividendSymbols,
  withResolvedSymbols,
} from '../../services/investment/stockTradeService';
import {
  buildCurrentHoldings,
  buildPortfolio,
  buildPortfolioInsights,
  stockGroupKey,
  type StockPosition,
} from '../../services/investment/portfolioService';
import {
  filterByDateRange,
  sumRealizedPnl,
} from '../../services/investment/investmentFilters';
import {
  createEmptyStockPriceCache,
  getLatestQuotes,
  getPreviousQuotes,
  summarizeQuoteFreshness,
  StockPriceCache,
} from '../../services/investment/stockPriceService';
import { StockInfoCache } from '../../services/investment/stockInfoService';
import { computeInvestmentAssetTimeline } from '../../services/investment/investmentTimelineService';
import { computePortfolioPeriodReturn } from '../../services/investment/investmentReturnService';
import { buildInvestmentIntegrity } from '../../services/investment/investmentDataIntegrityService';
import { buildInvestmentPnlViewModel } from './investmentPnlViewModel';
import { buildInvestmentPerformanceViewModel } from './investmentPerformanceViewModel';
import { SHARED_ACCOUNTS } from '../../config/constants';
import { getYmdKey } from '../../services/core/parsing';

export interface InvestmentViewModelInput {
  records: RawRecord[];
  ownership: 'all' | StockOwnership;
  account?: string | null;
  infoCache: StockInfoCache | null;
  priceCache: StockPriceCache | null;
  startDate: Date;
  endDate: Date;
  /** Deterministic clock for quote freshness (tests); production uses now. */
  today?: Date;
}

export function collectInvestmentSymbols(options: {
  records: RawRecord[];
  ownership: 'all' | StockOwnership;
  byName?: Parameters<typeof withResolvedSymbols>[1];
}): string[] {
  const parsed = deriveStockData(options.records);
  const trades = withResolvedSymbols(parsed.trades, options.byName)
    .filter(trade => options.ownership === 'all' || trade.ownership === options.ownership);
  const dividends = withResolvedDividendSymbols(parsed.dividends, options.byName)
    .filter(dividend => options.ownership === 'all' || dividend.ownership === options.ownership);
  return Array.from(new Set(
    [
      ...trades.map(trade => trade.symbol),
      ...dividends.map(dividend => dividend.symbol),
    ].filter((symbol): symbol is string => Boolean(symbol)),
  ));
}

/** Earliest trade/dividend date in scope, used to backfill price history. */
export function getEarliestInvestmentDate(options: {
  records: RawRecord[];
  ownership: 'all' | StockOwnership;
}): string | null {
  const parsed = deriveStockData(options.records);
  const inScope = (ownership: StockOwnership) => (
    options.ownership === 'all' || ownership === options.ownership
  );
  const dates = [
    ...parsed.trades.filter(trade => inScope(trade.ownership)).map(trade => trade.date),
    ...parsed.dividends.filter(dividend => inScope(dividend.ownership)).map(dividend => dividend.date),
  ].filter(date => /^\d{8}$/.test(date)).sort();
  return dates[0] || null;
}

export function buildInvestmentScreenData(input: InvestmentViewModelInput) {
  const parsed = deriveStockData(input.records);
  const stockData = {
    ...parsed,
    trades: withResolvedSymbols(parsed.trades, input.infoCache?.byName),
    dividends: withResolvedDividendSymbols(parsed.dividends, input.infoCache?.byName),
  };
  const filteredTrades = input.ownership === 'all'
    ? stockData.trades
    : stockData.trades.filter(trade => trade.ownership === input.ownership);
  const filteredDividends = input.ownership === 'all'
    ? stockData.dividends
    : stockData.dividends.filter(dividend => dividend.ownership === input.ownership);
  const accountTrades = input.account
    ? filteredTrades.filter(trade => trade.account === input.account)
    : filteredTrades;
  const accountDividends = input.account
    ? filteredDividends.filter(dividend => dividend.account === input.account)
    : filteredDividends;
  const ownershipIssues = input.ownership === 'all'
    ? stockData.issues
    : stockData.issues.filter(issue => {
      const isShared = SHARED_ACCOUNTS.includes(issue.account)
        || issue.account === '共享股票帳戶';
      return input.ownership === 'shared' ? isShared : !isShared;
    });
  const filteredIssues = input.account
    ? ownershipIssues.filter(issue => issue.account === input.account)
    : ownershipIssues;
  const symbols = Array.from(new Set(
    [
      ...accountTrades.map(trade => trade.symbol),
      ...accountDividends.map(dividend => dividend.symbol),
    ].filter((symbol): symbol is string => Boolean(symbol)),
  ));
  const quotes = input.priceCache ? getLatestQuotes(input.priceCache, symbols, input.today) : {};
  const previousQuotes = input.priceCache
    ? getPreviousQuotes(input.priceCache, symbols, input.today)
    : {};
  const portfolio = buildPortfolio(accountTrades, quotes, accountDividends);
  const today = input.today || new Date();
  const todayKey = getYmdKey(today);
  const todayNetShares = new Map<string, number>();
  accountTrades.forEach(trade => {
    if (trade.date !== todayKey) return;
    const key = stockGroupKey(trade);
    const delta = trade.side === 'buy' ? trade.shares : -trade.shares;
    todayNetShares.set(key, (todayNetShares.get(key) || 0) + delta);
  });
  const previousSharesById = new Map<string, number>();
  portfolio.positions.forEach(position => {
    previousSharesById.set(
      position.id,
      Math.max(0, position.shares - (todayNetShares.get(position.id) || 0)),
    );
  });
  const insights = buildPortfolioInsights(
    portfolio.positions,
    portfolio.realizedTrades,
    previousQuotes,
    previousSharesById,
  );
  const heldSymbols = Array.from(new Set(
    portfolio.positions
      .map(position => position.symbol)
      .filter((symbol): symbol is string => Boolean(symbol)),
  ));
  const quoteFreshness = summarizeQuoteFreshness(
    input.priceCache ?? createEmptyStockPriceCache(),
    heldSymbols,
    { today: input.today },
  );
  const staleSymbols = new Set(quoteFreshness.staleSymbols);
  const stalePositions: StockPosition[] = portfolio.positions.filter(
    position => Boolean(position.symbol && staleSymbols.has(position.symbol)),
  );
  const timelineThroughDate = input.endDate.getTime() > today.getTime()
    ? today
    : input.endDate;
  const rangeRealizedTrades = filterByDateRange(portfolio.realizedTrades, input.startDate, input.endDate);
  const rangeDividends = filterByDateRange(accountDividends, input.startDate, input.endDate);
  const includedTradeIds = new Set(accountTrades.map(trade => trade.id));
  const ownedFees = input.ownership === 'all'
    ? stockData.fees
    : stockData.fees.filter(fee => fee.ownership === input.ownership);
  const unmatchedFees = ownedFees.filter(
    fee => !fee.matchedTradeIds.some(id => includedTradeIds.has(id)),
  );
  const ownedCapitalLosses = input.ownership === 'all'
    ? stockData.capitalLosses
    : stockData.capitalLosses.filter(loss => loss.ownership === input.ownership);
  const integrity = buildInvestmentIntegrity({
    trades: accountTrades,
    fees: ownedFees,
    capitalLosses: ownedCapitalLosses,
    issues: filteredIssues,
    qualityIssues: portfolio.qualityIssues,
    positions: portfolio.positions,
    staleSymbols: quoteFreshness.staleSymbols,
  });
  const periodRealizedPnl = sumRealizedPnl(rangeRealizedTrades);
  const rangeFilteredTrades = filterByDateRange(accountTrades, input.startDate, input.endDate)
    .sort((a, b) => b.date.localeCompare(a.date) || b.lineNumber - a.lineNumber);
  const moverByPositionId = new Map(insights.movers.map(mover => [mover.id, mover]));
  const currentHoldings = buildCurrentHoldings(portfolio.positions);
  const periodReturnsById = new Map<string, { return5d?: number; return20d?: number; returnYtd?: number }>();
  (['5d', '20d', 'ytd'] as const).forEach(period => {
    const performance = buildInvestmentPerformanceViewModel({
      holdings: currentHoldings,
      priceCache: input.priceCache,
      period,
      trades: accountTrades,
      today,
    });
    performance.rows.forEach(row => {
      const current = periodReturnsById.get(row.id) || {};
      periodReturnsById.set(row.id, {
        ...current,
        ...(period === '5d' ? { return5d: row.changePercent } : {}),
        ...(period === '20d' ? { return20d: row.changePercent } : {}),
        ...(period === 'ytd' ? { returnYtd: row.changePercent } : {}),
      });
    });
  });
  const pnl = buildInvestmentPnlViewModel({
    holdings: currentHoldings,
    moversById: moverByPositionId,
    periodReturnsById,
    dividends: rangeDividends,
  });
  const periodReturn = computePortfolioPeriodReturn({
    trades: accountTrades,
    dividends: accountDividends,
    priceCache: input.priceCache,
    startDate: input.startDate,
    endDate: input.endDate,
    today: input.today,
  });

  return {
    currentHoldings,
    filteredIssues,
    filteredTrades: accountTrades,
    filteredDividends: accountDividends,
    hasStockData: accountTrades.length > 0
      || accountDividends.length > 0
      || filteredIssues.length > 0
      || portfolio.qualityIssues.length > 0,
    insights,
    integrity,
    assetTimeline: computeInvestmentAssetTimeline(
      accountTrades,
      quotes,
      timelineThroughDate,
      input.priceCache,
    ),
    moverByPositionId,
    portfolio,
    qualityIssues: portfolio.qualityIssues,
    quoteFreshness,
    stalePositions,
    periodReturn,
    unmatchedFees,
    rangeFilteredTrades,
    rangeRealizedTrades,
    periodRealizedPnl,
    pnl,
    stockData,
    symbols,
  };
}
