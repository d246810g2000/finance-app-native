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
  | 'corporate_action';

export interface StockNoteIssue {
  id: string;
  sourceId: string;
  date: string;
  side: StockTradeSide | 'corporate_action' | 'dividend';
  amount: number;
  account: string;
  note: string;
  reasons: StockNoteIssueReason[];
  expectedFormat: string;
}

export interface StockDataResult {
  trades: StockTrade[];
  dividends: StockDividend[];
  issues: StockNoteIssue[];
}
