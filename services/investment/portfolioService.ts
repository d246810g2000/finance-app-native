import {
  StockDividend,
  StockOwnership,
  StockTrade,
  roundStockPrincipal,
} from './stockTradeService';
import { amountTolerance } from './stockNoteParse';
import { StockPriceQuote } from './stockPriceService';

export interface StockLot {
  id: string;
  name: string;
  symbol?: string;
  account: string;
  ownership: StockOwnership;
  shares: number;
  purchasePrice: number;
  /** Remaining FIFO cost basis for these shares (floored like broker 成交價金). */
  cost: number;
  /** Buy fee still inside `cost`; it was paid from cash, not the brokerage account. */
  fee?: number;
  date: string;
}

export interface StockPosition {
  id: string;
  name: string;
  symbol?: string;
  account: string;
  ownership: StockOwnership;
  shares: number;
  averageCost: number;
  totalCost: number;
  latestPrice?: number;
  latestPriceDate?: string;
  marketValue?: number;
  unrealizedPnl?: number;
  unrealizedPnlPercent?: number;
  /**
   * Buy fees still held in this position's cost basis. Fees are charged to cash but
   * not transferred into the brokerage balance, so net worth has to add them back.
   */
  heldBuyFees?: number;
}

export interface StockRealizedTrade {
  id: string;
  kind: 'sell' | 'dividend';
  name: string;
  symbol?: string;
  account: string;
  ownership: StockOwnership;
  date: string;
  shares: number;
  /** FIFO-weighted unit cost for matched shares; note cost price for unmatched sells. */
  costPrice: number;
  salePrice: number;
  dividendPerShare?: number;
  pnl: number;
  /** FIFO cost consumed by the matched shares (0 for dividends / fully unmatched sells). */
  matchedCost?: number;
  /** Sold shares that had no buy lot to match. */
  unmatchedShares?: number;
  /** Sale proceeds attributable to matched shares, net of matched fees. */
  saleProceeds?: number;
  /** Broker fee / tax charged on this trade (pro-rated to matched shares for sells). */
  fee?: number;
  /** Expected cash from the dividend note (shares × DPS) vs the credited `pnl`. */
  expectedAmount?: number;
  /** 備註 cost price, kept only for reconciliation against the FIFO basis. */
  noteCostPrice?: number;
}

export type PortfolioQualityIssueKind =
  | 'unmatched_sell'
  | 'cost_price_mismatch'
  | 'sale_proceeds_mismatch'
  | 'missing_buy_price'
  | 'missing_sell_price'
  | 'dividend_amount_mismatch';

export interface PortfolioQualityIssue {
  id: string;
  kind: PortfolioQualityIssueKind;
  tradeId: string;
  date: string;
  name: string;
  symbol?: string;
  account: string;
  ownership: StockOwnership;
  shares: number;
  unmatchedShares?: number;
  expectedCost?: number;
  noteCost?: number;
  difference?: number;
  message: string;
}

export interface PortfolioResult {
  positions: StockPosition[];
  realizedTrades: StockRealizedTrade[];
  realizedPnl: number;
  /** Non-fatal data gaps that must be surfaced instead of silently dropped. */
  qualityIssues: PortfolioQualityIssue[];
  /** 公司配股 grants applied as zero-cost lots. */
  corporateActions: StockTrade[];
  /** Broker fees / taxes attached to trades in this portfolio. */
  totalFees: number;
}

export interface PositionMover {
  id: string;
  name: string;
  symbol?: string;
  shares: number;
  previousClose: number;
  currentClose: number;
  change: number;
  changePercent: number;
  date?: string;
}

export interface AllocationItem {
  id: string;
  name: string;
  value: number;
  weight: number;
}

export interface PortfolioInsights {
  totalMarketValue: number;
  totalCost: number;
  unrealizedPnl: number;
  realizedPnl: number;
  totalPnl: number;
  totalReturnRate: number;
  dayPnl: number;
  dayPnlPercent: number;
  dayAdvances: number;
  dayDeclines: number;
  dayFlat: number;
  dayValuedAt?: string;
  /** Oldest quote date used by the day P&L movers. */
  dayValuedFrom?: string;
  /** True when movers used quotes from more than one trading date. */
  dayPnlMixedDates: boolean;
  movers: PositionMover[];
  allocation: AllocationItem[];
  accountAllocation: AllocationItem[];
  top1Weight: number;
  top3Weight: number;
  concentrationStatus: 'balanced' | 'watch' | 'high';
  missingPrices: StockPosition[];
  bestPosition?: StockPosition;
  worstPosition?: StockPosition;
}

export interface CurrentHolding {
  id: string;
  name: string;
  symbol?: string;
  shares: number;
  totalCost: number;
  averageCost: number;
  latestPrice?: number;
  latestPriceDate?: string;
  /** Present only when every underlying account lot has a current close. */
  marketValue?: number;
  unrealizedPnl?: number;
  displayValue: number;
  /** Cost basis of the shares that do have a close. */
  pricedCost?: number;
  /** Market value of the shares that do have a close. */
  pricedMarketValue?: number;
  /** Cost carried by shares that have no close yet. */
  unpricedCost?: number;
  /** Shares without a close. */
  unpricedShares?: number;
  /** pricedMarketValue + unpricedCost; the one total every surface should use. */
  valuation?: number;
  /** False when at least one share is carried at cost. */
  fullyPriced?: boolean;
}

/** Total valuation shared by the dashboard card, P&L table and detail panels. */
export function currentHoldingValuation(holding: CurrentHolding): number {
  return holding.valuation ?? holding.marketValue ?? holding.displayValue;
}

/** Cost basis that is actually backed by a close (denominator for P&L%). */
export function currentHoldingPricedCost(holding: CurrentHolding): number {
  return holding.pricedCost ?? (holding.marketValue !== undefined ? holding.totalCost : 0);
}

/** Cost carried for shares without a close. */
export function currentHoldingUnpricedCost(holding: CurrentHolding): number {
  return holding.unpricedCost
    ?? (holding.marketValue === undefined ? holding.totalCost : 0);
}

export function currentHoldingIsFullyPriced(holding: CurrentHolding): boolean {
  return holding.fullyPriced ?? holding.marketValue !== undefined;
}

function normalizeInstrumentName(name: string): string {
  return String(name || '').trim().toUpperCase();
}

/**
 * Symbol is the identity when known, so 「0050」 and 「元大台灣50」 share one lot book.
 * Name is only a fallback for instruments without a resolvable ticker.
 */
function instrumentKey(trade: StockTrade): string {
  return trade.symbol
    ? `symbol:${trade.symbol.toUpperCase()}`
    : `name:${normalizeInstrumentName(trade.name)}`;
}

/** Position bucket: ownership ¦ account ¦ symbol (or normalized name). */
export function stockGroupKey(trade: StockTrade): string {
  return [trade.ownership, trade.account, instrumentKey(trade)].join('¦');
}

/** Normalize 0900 / 09:00 / 9:00 into a comparable HHMM key. */
function sortableTime(time?: string): string {
  const digits = String(time || '').replace(/\D/g, '');
  return digits ? digits.slice(0, 4).padStart(4, '0') : '0000';
}

/**
 * FIFO order: date → time → original record order → note line.
 * Input order is the stable fallback for hand-built trades without a record index.
 */
function sortTrades(trades: StockTrade[]): StockTrade[] {
  return trades
    .map((trade, index) => ({ trade, index }))
    .sort((a, b) => {
      const byDate = a.trade.date.localeCompare(b.trade.date);
      if (byDate !== 0) return byDate;
      const byTime = sortableTime(a.trade.time).localeCompare(sortableTime(b.trade.time));
      if (byTime !== 0) return byTime;
      const orderA = a.trade.recordIndex ?? a.index;
      const orderB = b.trade.recordIndex ?? b.index;
      if (orderA !== orderB) return orderA - orderB;
      return a.trade.lineNumber - b.trade.lineNumber;
    })
    .map(item => item.trade);
}

function buildPosition(
  key: string,
  lots: StockLot[],
  quotes: Record<string, StockPriceQuote>,
): StockPosition {
  const shares = lots.reduce((sum, lot) => sum + lot.shares, 0);
  const totalCost = lots.reduce((sum, lot) => sum + lot.cost, 0);
  const heldBuyFees = lots.reduce((sum, lot) => sum + (lot.fee || 0), 0);
  const first = lots[0];
  const quote = first.symbol ? quotes[first.symbol] : undefined;
  const marketValue = quote ? quote.close * shares : undefined;
  const unrealizedPnl = marketValue === undefined ? undefined : marketValue - totalCost;

  return {
    id: key,
    name: first.name,
    symbol: first.symbol,
    account: first.account,
    ownership: first.ownership,
    shares,
    averageCost: shares > 0 ? totalCost / shares : 0,
    totalCost,
    latestPrice: quote?.close,
    latestPriceDate: quote?.date,
    marketValue,
    unrealizedPnl,
    unrealizedPnlPercent: unrealizedPnl === undefined || totalCost === 0
      ? undefined
      : (unrealizedPnl / totalCost) * 100,
    heldBuyFees,
  };
}

function positionValue(position: StockPosition): number {
  return position.marketValue ?? position.totalCost;
}

function positionMergeKey(position: StockPosition): string {
  return position.symbol || `name:${position.name}`;
}

function positionDisplayName(position: StockPosition): string {
  return position.symbol ? `${position.name} ${position.symbol}` : position.name;
}

/** Merge account-level FIFO positions into one current balance per tradable symbol. */
export function buildCurrentHoldings(positions: StockPosition[]): CurrentHolding[] {
  const groups = new Map<string, StockPosition[]>();

  positions.forEach(position => {
    if (position.shares <= 0) return;
    const key = positionMergeKey(position);
    groups.set(key, [...(groups.get(key) || []), position]);
  });

  return Array.from(groups.entries()).map(([id, parts]) => {
    const shares = parts.reduce((sum, position) => sum + position.shares, 0);
    const totalCost = parts.reduce((sum, position) => sum + position.totalCost, 0);
    const pricedParts = parts.filter(position => position.marketValue !== undefined);
    const unpricedParts = parts.filter(position => position.marketValue === undefined);
    const pricedMarketValue = pricedParts.reduce(
      (sum, position) => sum + (position.marketValue || 0),
      0,
    );
    const pricedCost = pricedParts.reduce((sum, position) => sum + position.totalCost, 0);
    const unpricedCost = unpricedParts.reduce((sum, position) => sum + position.totalCost, 0);
    const unpricedShares = unpricedParts.reduce((sum, position) => sum + position.shares, 0);
    const fullyPriced = unpricedParts.length === 0;
    const marketValue = fullyPriced ? pricedMarketValue : undefined;
    const valuation = pricedMarketValue + unpricedCost;
    const priced = parts.find(position => position.latestPrice !== undefined);
    const latestPriceDate = parts
      .map(position => position.latestPriceDate)
      .filter((date): date is string => Boolean(date))
      .sort()
      .pop();

    return {
      id,
      name: parts[0].name,
      symbol: parts[0].symbol,
      shares,
      totalCost,
      averageCost: shares > 0 ? totalCost / shares : 0,
      latestPrice: priced?.latestPrice,
      latestPriceDate,
      marketValue,
      unrealizedPnl: pricedParts.length > 0 ? pricedMarketValue - pricedCost : undefined,
      displayValue: valuation,
      pricedCost,
      pricedMarketValue,
      unpricedCost,
      unpricedShares,
      valuation,
      fullyPriced,
    };
  }).sort((a, b) => b.displayValue - a.displayValue || a.name.localeCompare(b.name));
}

/** Merge personal + shared lots of the same symbol for overview allocation. */
function buildAllocation(
  positions: StockPosition[],
  totalValue: number,
  maxItems = 4,
): AllocationItem[] {
  if (totalValue <= 0) return [];

  const merged = new Map<string, { name: string; value: number }>();
  positions.forEach(position => {
    const key = positionMergeKey(position);
    const existing = merged.get(key);
    const value = positionValue(position);
    if (existing) {
      existing.value += value;
    } else {
      merged.set(key, { name: positionDisplayName(position), value });
    }
  });

  const ranked = Array.from(merged.entries())
    .map(([id, item]) => ({
      id,
      name: item.name,
      value: item.value,
      weight: (item.value / totalValue) * 100,
    }))
    .sort((a, b) => b.value - a.value);

  const visible = ranked.slice(0, maxItems);
  const otherValue = ranked.slice(maxItems).reduce((sum, item) => sum + item.value, 0);
  if (otherValue > 0) {
    visible.push({
      id: '__other__',
      name: '其他',
      value: otherValue,
      weight: (otherValue / totalValue) * 100,
    });
  }
  return visible;
}

function mergeMoversBySymbol(
  positions: StockPosition[],
  previousQuotes: Record<string, StockPriceQuote>,
  previousSharesById?: Map<string, number>,
): PositionMover[] {
  const moverMap = new Map<string, PositionMover>();

  positions.forEach(position => {
    const previous = position.symbol ? previousQuotes[position.symbol] : undefined;
    if (!previous || position.latestPrice === undefined) return;

    // Shares held before the previous close; today's buys must not collect yesterday's move.
    const shares = previousSharesById?.get(position.id) ?? position.shares;
    if (shares <= 0) return;

    const change = (position.latestPrice - previous.close) * shares;
    const changePercent = previous.close > 0
      ? ((position.latestPrice - previous.close) / previous.close) * 100
      : 0;
    const key = positionMergeKey(position);
    const existing = moverMap.get(key);

    if (existing) {
      existing.shares += shares;
      existing.change += change;
      return;
    }

    moverMap.set(key, {
      id: key,
      name: position.name,
      symbol: position.symbol,
      shares,
      previousClose: previous.close,
      currentClose: position.latestPrice,
      change,
      changePercent,
      date: position.latestPriceDate,
    });
  });

  return Array.from(moverMap.values())
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
}

/** Build portfolio-level insight suitable for daily close data and FIFO lots. */
export function buildPortfolioInsights(
  positions: StockPosition[],
  realizedTrades: StockRealizedTrade[],
  previousQuotes: Record<string, StockPriceQuote> = {},
  previousSharesById?: Map<string, number>,
): PortfolioInsights {
  const totalMarketValue = positions.reduce((sum, position) => sum + positionValue(position), 0);
  const totalCost = positions.reduce((sum, position) => sum + position.totalCost, 0);
  const unrealizedPnl = positions.reduce((sum, position) => sum + (position.unrealizedPnl || 0), 0);
  const realizedPnl = realizedTrades.reduce((sum, trade) => sum + trade.pnl, 0);
  const realizedCost = realizedTrades.reduce(
    (sum, trade) => sum + (trade.matchedCost ?? roundStockPrincipal(trade.costPrice, trade.shares)),
    0,
  );
  const totalInvestedCost = totalCost + realizedCost;

  const movers = mergeMoversBySymbol(positions, previousQuotes, previousSharesById);
  const dayPnl = movers.reduce((sum, mover) => sum + mover.change, 0);
  const previousValue = movers.reduce(
    (sum, mover) => sum + mover.previousClose * mover.shares,
    0,
  );
  const dates = positions
    .map(position => position.latestPriceDate)
    .filter((date): date is string => Boolean(date))
    .sort();
  const moverDates = movers
    .map(mover => mover.date)
    .filter((date): date is string => Boolean(date))
    .sort();
  const dayDates = moverDates.length > 0 ? moverDates : dates;
  const dayValuedFrom = dayDates[0];
  const dayValuedAt = dayDates[dayDates.length - 1];

  const accountMap = new Map<string, number>();
  positions.forEach(position => {
    accountMap.set(
      position.account,
      (accountMap.get(position.account) || 0) + positionValue(position),
    );
  });
  const accountAllocation = Array.from(accountMap.entries())
    .map(([account, value]) => ({
      id: account,
      name: account,
      value,
      weight: totalMarketValue > 0 ? (value / totalMarketValue) * 100 : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const mergedBySymbol = buildAllocation(positions, totalMarketValue, positions.length);
  const top1Weight = mergedBySymbol[0]?.weight ?? 0;
  const top3Weight = mergedBySymbol
    .filter(item => item.id !== '__other__')
    .slice(0, 3)
    .reduce((sum, item) => sum + item.weight, 0);

  const positionsWithPnl = positions.filter(
    position => position.unrealizedPnl !== undefined,
  );
  const bestPosition = positionsWithPnl.length > 0
    ? [...positionsWithPnl].sort(
      (a, b) => (b.unrealizedPnl || 0) - (a.unrealizedPnl || 0),
    )[0]
    : undefined;
  const worstPosition = positionsWithPnl.length > 0
    ? [...positionsWithPnl].sort(
      (a, b) => (a.unrealizedPnl || 0) - (b.unrealizedPnl || 0),
    )[0]
    : undefined;

  return {
    totalMarketValue,
    totalCost,
    unrealizedPnl,
    realizedPnl,
    totalPnl: unrealizedPnl + realizedPnl,
    totalReturnRate: totalInvestedCost > 0
      ? ((unrealizedPnl + realizedPnl) / totalInvestedCost) * 100
      : 0,
    dayPnl,
    dayPnlPercent: previousValue > 0 ? (dayPnl / previousValue) * 100 : 0,
    dayAdvances: movers.filter(mover => mover.change > 0).length,
    dayDeclines: movers.filter(mover => mover.change < 0).length,
    dayFlat: movers.filter(mover => mover.change === 0).length,
    dayValuedAt,
    dayValuedFrom,
    dayPnlMixedDates: Boolean(dayValuedFrom && dayValuedAt && dayValuedFrom !== dayValuedAt),
    movers,
    allocation: buildAllocation(positions, totalMarketValue, 4),
    accountAllocation,
    top1Weight,
    top3Weight,
    concentrationStatus: top1Weight >= 40 || top3Weight >= 75
      ? 'high'
      : top1Weight >= 25 || top3Weight >= 55
        ? 'watch'
        : 'balanced',
    missingPrices: positions.filter(position => position.marketValue === undefined),
    bestPosition,
    worstPosition,
  };
}

interface LotConsumption {
  matchedShares: number;
  matchedCost: number;
}

/**
 * Consume the oldest lots first. Cost is drawn from each lot's remaining basis so
 * matched cost + remaining basis always adds back to the original buy principal.
 */
function consumeLots(lots: StockLot[], requestedShares: number): LotConsumption {
  let remaining = requestedShares;
  let matchedCost = 0;

  while (remaining > 0 && lots.length > 0) {
    const lot = lots[0];
    const matched = Math.min(remaining, lot.shares);
    const costPortion = matched >= lot.shares
      ? lot.cost
      : Math.round((lot.cost * matched) / lot.shares);
    const feePortion = lot.fee
      ? (matched >= lot.shares ? lot.fee : Math.round((lot.fee * matched) / lot.shares))
      : 0;

    lot.shares -= matched;
    lot.cost -= costPortion;
    if (lot.fee) lot.fee -= feePortion;
    remaining -= matched;
    matchedCost += costPortion;

    if (lot.shares <= 0) lots.shift();
  }

  return { matchedShares: requestedShares - remaining, matchedCost };
}

/** Build current holdings and realized P&L using FIFO matching (+ cash dividends). */
export function buildPortfolio(
  inputTrades: StockTrade[],
  quotes: Record<string, StockPriceQuote> = {},
  dividends: StockDividend[] = [],
): PortfolioResult {
  const lotsByGroup = new Map<string, StockLot[]>();
  const realizedTrades: StockRealizedTrade[] = [];
  const qualityIssues: PortfolioQualityIssue[] = [];
  const corporateActions: StockTrade[] = [];

  sortTrades(inputTrades).forEach(trade => {
    const key = stockGroupKey(trade);
    const lots = lotsByGroup.get(key) || [];
    lotsByGroup.set(key, lots);

    if (trade.side === 'buy') {
      if (trade.purchasePrice === undefined || (!trade.purchasePrice && !trade.corporateAction)) {
        qualityIssues.push({
          id: `${trade.id}:missing_buy_price`,
          kind: 'missing_buy_price',
          tradeId: trade.id,
          date: trade.date,
          name: trade.name,
          symbol: trade.symbol,
          account: trade.account,
          ownership: trade.ownership,
          shares: trade.shares,
          message: `買進 ${trade.name} ${trade.shares} 股缺少買進價，未建立庫存批次`,
        });
        return;
      }
      const principal = roundStockPrincipal(trade.purchasePrice, trade.shares);
      lots.push({
        id: trade.id,
        name: trade.name,
        symbol: trade.symbol,
        account: trade.account,
        ownership: trade.ownership,
        shares: trade.shares,
        purchasePrice: trade.purchasePrice,
        cost: principal + (trade.fee || 0),
        fee: trade.fee || 0,
        date: trade.date,
      });
      if (trade.corporateAction) corporateActions.push(trade);
      return;
    }

    if (!trade.costPrice || !trade.salePrice) {
      qualityIssues.push({
        id: `${trade.id}:missing_sell_price`,
        kind: 'missing_sell_price',
        tradeId: trade.id,
        date: trade.date,
        name: trade.name,
        symbol: trade.symbol,
        account: trade.account,
        ownership: trade.ownership,
        shares: trade.shares,
        message: `賣出 ${trade.name} ${trade.shares} 股缺少成本價或賣出價，無法配對`,
      });
      return;
    }

    const consumption = consumeLots(lots, trade.shares);
    const unmatchedShares = trade.shares - consumption.matchedShares;
    const feePortion = trade.fee && trade.shares > 0
      ? Math.round(trade.fee * (consumption.matchedShares / trade.shares))
      : 0;
    const saleProceeds = roundStockPrincipal(trade.salePrice, consumption.matchedShares) - feePortion;
    const pnl = saleProceeds - consumption.matchedCost;
    const matchedCostPrice = consumption.matchedShares > 0
      ? consumption.matchedCost / consumption.matchedShares
      : trade.costPrice;

    realizedTrades.push({
      id: trade.id,
      kind: 'sell',
      name: trade.name,
      symbol: trade.symbol,
      account: trade.account,
      ownership: trade.ownership,
      date: trade.date,
      shares: trade.shares,
      costPrice: matchedCostPrice,
      salePrice: trade.salePrice,
      pnl,
      matchedCost: consumption.matchedCost,
      unmatchedShares,
      saleProceeds,
      fee: feePortion,
      noteCostPrice: trade.costPrice,
    });

    if (unmatchedShares > 0) {
      qualityIssues.push({
        id: `${trade.id}:unmatched`,
        kind: 'unmatched_sell',
        tradeId: trade.id,
        date: trade.date,
        name: trade.name,
        symbol: trade.symbol,
        account: trade.account,
        ownership: trade.ownership,
        shares: trade.shares,
        unmatchedShares,
        message: `賣出 ${trade.name} ${trade.shares} 股，僅配對 ${consumption.matchedShares} 股，${unmatchedShares} 股缺少買進批次`,
      });
    }

    const noteProceeds = roundStockPrincipal(trade.salePrice, trade.shares);
    if (
      trade.cashDifference !== undefined
      && Math.abs(trade.cashDifference) > Math.max(200, Math.round(noteProceeds * 0.002))
    ) {
      qualityIssues.push({
        id: `${trade.id}:cash`,
        kind: 'sale_proceeds_mismatch',
        tradeId: trade.id,
        date: trade.date,
        name: trade.name,
        symbol: trade.symbol,
        account: trade.account,
        ownership: trade.ownership,
        shares: trade.shares,
        expectedCost: trade.cashProceeds,
        noteCost: noteProceeds,
        difference: trade.cashDifference,
        message: `備註價金 ${noteProceeds} 與實際入帳 ${trade.cashProceeds ?? 0} 相差 ${trade.cashDifference}`,
      });
    }

    if (consumption.matchedShares > 0) {
      const noteCost = roundStockPrincipal(trade.costPrice, consumption.matchedShares);
      const difference = noteCost - consumption.matchedCost;
      if (Math.abs(difference) > amountTolerance(noteCost)) {
        qualityIssues.push({
          id: `${trade.id}:cost`,
          kind: 'cost_price_mismatch',
          tradeId: trade.id,
          date: trade.date,
          name: trade.name,
          symbol: trade.symbol,
          account: trade.account,
          ownership: trade.ownership,
          shares: trade.shares,
          expectedCost: consumption.matchedCost,
          noteCost,
          difference,
          message: `備註成本 ${noteCost} 與 FIFO 配對成本 ${consumption.matchedCost} 相差 ${difference}`,
        });
      }
    }
  });

  dividends.forEach(dividend => {
    realizedTrades.push({
      id: dividend.id,
      kind: 'dividend',
      name: dividend.name,
      symbol: dividend.symbol,
      account: dividend.account,
      ownership: dividend.ownership,
      date: dividend.date,
      shares: dividend.shares,
      costPrice: 0,
      salePrice: dividend.dividendPerShare,
      dividendPerShare: dividend.dividendPerShare,
      pnl: dividend.amount,
      expectedAmount: dividend.expectedAmount,
      matchedCost: 0,
      unmatchedShares: 0,
      saleProceeds: dividend.amount,
    });

    const difference = dividend.amount - dividend.expectedAmount;
    if (
      dividend.expectedAmount > 0
      && Math.abs(difference) > Math.max(100, dividend.expectedAmount * 0.05)
    ) {
      qualityIssues.push({
        id: `${dividend.id}:dividend_amount`,
        kind: 'dividend_amount_mismatch',
        tradeId: dividend.id,
        date: dividend.date,
        name: dividend.name,
        symbol: dividend.symbol,
        account: dividend.account,
        ownership: dividend.ownership,
        shares: dividend.shares,
        expectedCost: dividend.amount,
        noteCost: dividend.expectedAmount,
        difference,
        message: `股息入帳 ${dividend.amount} 與備註預期 ${dividend.expectedAmount} 相差 ${difference}`,
      });
    }
  });

  const positions = Array.from(lotsByGroup.entries())
    .filter(([, lots]) => lots.length > 0)
    .map(([key, lots]) => buildPosition(key, lots, quotes))
    .sort((a, b) => {
      const marketA = a.marketValue ?? -Infinity;
      const marketB = b.marketValue ?? -Infinity;
      return marketA !== marketB ? marketB - marketA : a.name.localeCompare(b.name);
    });

  return {
    positions,
    realizedTrades: realizedTrades.sort((a, b) => b.date.localeCompare(a.date)),
    realizedPnl: realizedTrades.reduce((sum, trade) => sum + trade.pnl, 0),
    qualityIssues,
    corporateActions,
    totalFees: inputTrades.reduce((sum, trade) => sum + (trade.fee || 0), 0),
  };
}
