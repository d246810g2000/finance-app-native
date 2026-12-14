/**
 * 投資部位估值：把持股換成「目前市值」，給淨資產用。
 *
 * 為什麼只加「未實現損益」：
 * - 股票買賣在 App 裡是「銀行 ↔ 證券戶」的轉帳，所以證券戶餘額已經含持股成本。
 * - 帳面淨資產 = 現金＋證券戶餘額（成本），再加上未實現損益才會等於市值。
 *
 * 沒有報價的持倉以成本計入，並回報缺價檔數，讓畫面可以標示而不是靜靜算錯。
 */
import type { RawRecord } from '../../types';
import { buildPortfolio, type StockPosition } from './portfolioService';
import { deriveStockData, withResolvedSymbols } from './stockTradeService';
import {
  getLatestQuotes,
  summarizeQuoteFreshness,
  type StockPriceCache,
} from './stockPriceService';

export interface InvestmentValuationAccount {
  account: string;
  cost: number;
  marketValue: number;
  unrealizedPnl: number;
  unpricedCount: number;
}

export interface InvestmentValuation {
  /** 持股成本（已實現的不算）。 */
  cost: number;
  /** 市值；缺價的持倉以成本計。 */
  marketValue: number;
  /** 只加總「有報價」的持倉，避免把缺價當成 0。 */
  unrealizedPnl: number;
  /**
   * 仍在持股成本內的買進手續費。
   *
   * 買進手續費是從現金扣、沒有轉進證券戶，但已算進 FIFO 成本；
   * 所以「帳面淨資產 + 未實現損益」會把它扣兩次，需加回。
   *
   * 這裡是全部持股內的買進費，包含缺價持倉；淨資產只可加回
   * `pricedHeldBuyFees`，因為缺價持倉已用成本計入市值。
   */
  heldBuyFees: number;
  /** 只計「有報價」持倉的買進手續費，供淨資產加回。 */
  pricedHeldBuyFees: number;
  pricedCount: number;
  unpricedCount: number;
  /** Held symbols whose newest close is older than the freshness window. */
  staleCount: number;
  /** 最新報價日期 YYYYMMDD；null 表示完全沒有報價。 */
  asOfDate: string | null;
  accounts: InvestmentValuationAccount[];
  hasHoldings: boolean;
}

export interface InvestmentValuationOptions {
  /** 只看這些證券帳戶；null／undefined 代表全部。 */
  accounts?: readonly string[] | null;
  /** 股票名稱 → 代號，讓沒有代號的舊紀錄也能對到報價。 */
  infoByName?: Record<string, string>;
  /** Deterministic clock for freshness (tests). */
  today?: Date;
}

const EMPTY: InvestmentValuation = {
  cost: 0,
  marketValue: 0,
  unrealizedPnl: 0,
  heldBuyFees: 0,
  pricedHeldBuyFees: 0,
  pricedCount: 0,
  unpricedCount: 0,
  staleCount: 0,
  asOfDate: null,
  accounts: [],
  hasHoldings: false,
};

function round(value: number): number {
  return Math.round(value);
}

export function buildInvestmentValuation(
  records: RawRecord[],
  priceCache: StockPriceCache | null,
  options: InvestmentValuationOptions = {},
): InvestmentValuation {
  const parsed = deriveStockData(records);
  const resolved = withResolvedSymbols(parsed.trades, options.infoByName);
  const scope = options.accounts
    ? resolved.filter((trade) => options.accounts!.includes(trade.account))
    : resolved;
  if (scope.length === 0) return EMPTY;

  const symbols = Array.from(new Set(
    scope
      .map((trade) => trade.symbol)
      .filter((symbol): symbol is string => Boolean(symbol)),
  ));
  const quotes = priceCache
    ? getLatestQuotes(priceCache, symbols, options.today)
    : {};
  const portfolio = buildPortfolio(scope, quotes);
  if (portfolio.positions.length === 0) return EMPTY;

  const heldSymbols = Array.from(new Set(
    portfolio.positions
      .map((position) => position.symbol)
      .filter((symbol): symbol is string => Boolean(symbol)),
  ));
  const freshness = priceCache
    ? summarizeQuoteFreshness(priceCache, heldSymbols, { today: options.today })
    : null;

  const accounts = new Map<string, InvestmentValuationAccount>();
  let cost = 0;
  let marketValue = 0;
  let unrealizedPnl = 0;
  let pricedCount = 0;
  let unpricedCount = 0;
  let heldBuyFees = 0;
  let pricedHeldBuyFees = 0;

  portfolio.positions.forEach((position: StockPosition) => {
    const positionCost = position.totalCost;
    const priced = position.marketValue !== undefined;
    const positionValue = priced ? position.marketValue! : positionCost;
    const pnl = priced ? position.marketValue! - positionCost : 0;

    cost += positionCost;
    marketValue += positionValue;
    heldBuyFees += position.heldBuyFees || 0;
    if (priced) {
      pricedCount += 1;
      pricedHeldBuyFees += position.heldBuyFees || 0;
      unrealizedPnl += pnl;
    } else {
      unpricedCount += 1;
    }

    const row = accounts.get(position.account) ?? {
      account: position.account,
      cost: 0,
      marketValue: 0,
      unrealizedPnl: 0,
      unpricedCount: 0,
    };
    row.cost += positionCost;
    row.marketValue += positionValue;
    row.unrealizedPnl += pnl;
    if (!priced) row.unpricedCount += 1;
    accounts.set(position.account, row);
  });

  const quoteDates = Object.values(quotes)
    .map((quote) => quote.date)
    .filter(Boolean)
    .sort();

  return {
    cost: round(cost),
    marketValue: round(marketValue),
    unrealizedPnl: round(unrealizedPnl),
    heldBuyFees: round(heldBuyFees),
    pricedHeldBuyFees: round(pricedHeldBuyFees),
    pricedCount,
    unpricedCount,
    staleCount: freshness?.stale ?? 0,
    asOfDate: quoteDates.length > 0 ? quoteDates[quoteDates.length - 1] : null,
    accounts: Array.from(accounts.values())
      .map((row) => ({
        ...row,
        cost: round(row.cost),
        marketValue: round(row.marketValue),
        unrealizedPnl: round(row.unrealizedPnl),
      }))
      .sort((left, right) => right.marketValue - left.marketValue),
    hasHoldings: true,
  };
}

/** 把 YYYYMMDD 轉成畫面用的 10/30；沒有報價回 null。 */
export function formatValuationDate(asOfDate: string | null): string | null {
  if (!asOfDate || !/^\d{8}$/.test(asOfDate)) return null;
  return `${Number(asOfDate.slice(4, 6))}/${Number(asOfDate.slice(6, 8))}`;
}
