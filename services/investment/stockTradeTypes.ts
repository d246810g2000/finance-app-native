/** 股票成交／股息／備註稽核的型別。 */

export type StockTradeSide = 'buy' | 'sell';
export type StockOwnership = 'personal' | 'shared';

export interface StockTrade {
  id: string;
  sourceId: string;
  date: string;
  /** Raw AndroMoney 時間 value (e.g. 0900 / 09:00); used to order same-day trades. */
  time?: string;
  /** Original record position in the imported ledger; used as a stable FIFO tiebreak. */
  recordIndex?: number;
  side: StockTradeSide;
  name: string;
  symbol?: string;
  shares: number;
  purchasePrice?: number;
  costPrice?: number;
  salePrice?: number;
  amount: number;
  sourceAmount: number;
  account: string;
  ownership: StockOwnership;
  lineNumber: number;
  note: string;
  /** Broker fee / securities tax matched from a separate 理財投資/手續費 record. */
  fee?: number;
  /**
   * Net cash actually received for this sell (轉帳 + 投資收入 − 投資支出 − 手續費).
   * Only set when a same-day, same-note cash movement could be matched.
   */
  cashProceeds?: number;
  /** 備註價金 − 手續費 − `cashProceeds`; non-zero means the ledger cash disagrees. */
  cashDifference?: number;
  /** 公司配股 (stock dividend) grant: adds shares without a cash purchase. */
  corporateAction?: boolean;
}

export interface StockDividend {
  id: string;
  sourceId: string;
  date: string;
  name: string;
  symbol?: string;
  shares: number;
  dividendPerShare: number;
  amount: number;
  expectedAmount: number;
  account: string;
  ownership: StockOwnership;
  lineNumber: number;
  note: string;
  project: string;
}

export type StockNoteIssueReason =
  | 'missing_note'
  | 'missing_name'
  | 'missing_buy_price'
  | 'missing_sell_prices'
  | 'missing_shares'
  | 'missing_dividend_per_share'
  | 'unparsed_line'
  | 'amount_mismatch'
  | 'unknown_currency'
  | 'unsupported_corporate_action'
  | 'corporate_action';

/** Broker fee ／ securities transaction tax recorded as a separate expense row. */
export interface StockFee {
  id: string;
  sourceId: string;
  date: string;
  amount: number;
  note: string;
  account: string;
  ownership: StockOwnership;
  /** Trades on the same date whose note matches; empty when no trade could be matched. */
  matchedTradeIds: string[];
}

/** `理財投資/股票` expense that reconciles to a sale loss, not a fee or tax. */
export interface StockCapitalLoss {
  id: string;
  sourceId: string;
  date: string;
  amount: number;
  note: string;
  account: string;
  ownership: StockOwnership;
  /** Sell trades whose note proceeds match this loss. */
  matchedTradeIds: string[];
}

export interface StockNoteIssue {
  id: string;
  sourceId: string;
  date: string;
  side: StockTradeSide | 'corporate_action' | 'dividend' | 'fee' | 'cash';
  amount: number;
  account: string;
  note: string;
  reasons: StockNoteIssueReason[];
  expectedFormat: string;
}

export interface StockDataResult {
  trades: StockTrade[];
  dividends: StockDividend[];
  /** Broker fees matched to trades (matchedTradeIds empty when unmatched). */
  fees: StockFee[];
  /** Matched capital-loss rows; informational, never counted as fees. */
  capitalLosses: StockCapitalLoss[];
  issues: StockNoteIssue[];
}
