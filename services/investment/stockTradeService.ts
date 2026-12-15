import { RawRecord } from '../../types';
import {
  ACCOUNT_CATEGORIES,
  PERSONAL_ACCOUNT_CATEGORIES,
  SHARED_ACCOUNT_CATEGORIES,
  SHARED_ACCOUNTS,
} from '../../config/constants';
import type {
  StockCapitalLoss,
  StockDataResult,
  StockDividend,
  StockFee,
  StockNoteIssue,
  StockNoteIssueReason,
  StockOwnership,
  StockTrade,
  StockTradeSide,
} from './stockTradeTypes';
import {
  amountTolerance,
  BUY_FORMAT,
  CORPORATE_ACTION_FORMAT,
  dividendExpectedFormat,
  isValidStockName,
  looksLikeDividendLine,
  normalizeStockNoteLines,
  parseBuyPrice,
  parseDividendName,
  parseDividendPerShare,
  parseName,
  parseQuantity,
  parseSellPrices,
  resolveStockSymbol,
  roundStockPrincipal,
  SELL_FORMAT,
  type ParsedPrices,
  type ParsedRecord,
  type ParsedStockLine,
} from './stockNoteParse';
import { convertAmountToTwd, resolveExchangeRate } from '../core/financialPolicy';

export type {
  StockCapitalLoss,
  StockDataResult,
  StockDividend,
  StockFee,
  StockNoteIssue,
  StockNoteIssueReason,
  StockOwnership,
  StockTrade,
  StockTradeSide,
} from './stockTradeTypes';
export {
  normalizeStockNoteLines,
  resolveStockSymbol,
  roundStockPrincipal,
  STOCK_NAME_ALIASES,
  withResolvedDividendSymbols,
  withResolvedSymbols,
} from './stockNoteParse';

export const SECURITIES_ACCOUNTS = ACCOUNT_CATEGORIES['證券戶'] || [];

/** Company trust contributions/matches have no tradable lot note and remain asset-account records. */
const NON_TRADE_SECURITIES_ACCOUNTS = new Set(['錼創信託']);

/** Share-changing actions that must not be booked as zero-cost grants without a known ratio. */
const UNSUPPORTED_CORPORATE_ACTION = /(減資|分割|反分割|增資)/;

const CASH_ACCOUNTS = new Set([
  ...(PERSONAL_ACCOUNT_CATEGORIES['現金'] || []),
  ...(PERSONAL_ACCOUNT_CATEGORIES['銀行'] || []),
  ...(PERSONAL_ACCOUNT_CATEGORIES['儲值卡'] || []),
  ...(SHARED_ACCOUNT_CATEGORIES['現金'] || []),
  ...(SHARED_ACCOUNT_CATEGORIES['銀行'] || []),
  ...(SHARED_ACCOUNT_CATEGORIES['儲值卡'] || []),
]);

function getOwnership(account: string): StockOwnership {
  return SHARED_ACCOUNTS.includes(account) ? 'shared' : 'personal';
}

function getSourceId(record: RawRecord): string {
  return String(record.id || record.uid
    || `${record['日期']}-${record['收款(轉入)'] || record['付款(轉出)'] || ''}-${record['金額']}`);
}

function isSecuritiesAccount(account: string): boolean {
  return SECURITIES_ACCOUNTS.includes(account);
}

function isCashAccount(account: string): boolean {
  return CASH_ACCOUNTS.has(account);
}

function getTradeSide(record: RawRecord): StockTradeSide | null {
  const to = String(record['收款(轉入)'] || '').trim();
  const from = String(record['付款(轉出)'] || '').trim();
  if (NON_TRADE_SECURITIES_ACCOUNTS.has(to) || NON_TRADE_SECURITIES_ACCOUNTS.has(from)) return null;
  if (isCashAccount(from) && isSecuritiesAccount(to)) return 'buy';
  if (isSecuritiesAccount(from) && isCashAccount(to)) return 'sell';
  return null;
}

function getStockAccount(record: RawRecord, side: StockTradeSide): string {
  return String((side === 'buy' ? record['收款(轉入)'] : record['付款(轉出)']) || '').trim();
}

function makeIssue(
  record: RawRecord,
  side: StockNoteIssue['side'],
  reasons: StockNoteIssueReason[],
  note = '',
): StockNoteIssue {
  const expectedFormat = side === 'sell'
    ? SELL_FORMAT
    : side === 'dividend'
      ? dividendExpectedFormat(note)
      : side === 'corporate_action'
        ? CORPORATE_ACTION_FORMAT
        : side === 'buy'
          ? BUY_FORMAT
          : '—';
  return {
    id: getSourceId(record),
    sourceId: getSourceId(record),
    date: String(record['日期'] || ''),
    side,
    amount: Number(record['金額'] || 0) || 0,
    account: side === 'corporate_action' || side === 'dividend' || side === 'cash'
      ? String(record['收款(轉入)'] || '').trim()
      : side === 'fee'
        ? String(record['付款(轉出)'] || '').trim()
        : getStockAccount(record, side as StockTradeSide),
    note,
    reasons: Array.from(new Set(reasons)),
    expectedFormat,
  };
}

function parseRecordLines(
  record: RawRecord,
  side: StockTradeSide,
  lines: string[],
  recordIndex: number,
  rate: number,
): ParsedRecord {
  const parsed: ParsedStockLine[] = [];
  const reasons = new Set<StockNoteIssueReason>();
  const sourceId = getSourceId(record);

  lines.forEach((line, index) => {
    const quantity = parseQuantity(line);
    const name = parseName(line);
    const prices: ParsedPrices = side === 'sell' ? parseSellPrices(line) : parseBuyPrice(line);

    if (!isValidStockName(name)) reasons.add('missing_name');
    if (!quantity.shares) reasons.add('missing_shares');
    if (side === 'buy' && !prices.purchasePrice) reasons.add('missing_buy_price');
    if (side === 'sell' && (!prices.costPrice || !prices.salePrice)) reasons.add('missing_sell_prices');

    if (!isValidStockName(name) || !quantity.shares) return;
    if (side === 'buy' && !prices.purchasePrice) return;
    if (side === 'sell' && (!prices.costPrice || !prices.salePrice)) return;

    parsed.push({
      name,
      shares: quantity.shares,
      purchasePrice: prices.purchasePrice,
      costPrice: prices.costPrice,
      salePrice: prices.salePrice,
      lineNumber: index + 1,
    });
  });

  if (parsed.length === 0 || parsed.length !== lines.length) {
    reasons.add('unparsed_line');
    return { reasons: Array.from(reasons) };
  }

  const expectedAmount = parsed.reduce((sum, item) => {
    const price = side === 'buy' ? item.purchasePrice : item.costPrice;
    return sum + roundStockPrincipal(price || 0, item.shares);
  }, 0);
  const sourceAmount = Number(record['金額'] || 0) || 0;
  if (Math.abs(expectedAmount - sourceAmount) > amountTolerance(sourceAmount)) {
    reasons.add('amount_mismatch');
    return { reasons: Array.from(reasons) };
  }

  const account = getStockAccount(record, side);
  const toTwd = (price?: number): number | undefined => (
    price === undefined ? undefined : price * rate
  );
  const trades = parsed.map(item => {
    const purchasePrice = toTwd(item.purchasePrice);
    const costPrice = toTwd(item.costPrice);
    const salePrice = toTwd(item.salePrice);
    return {
      id: `${sourceId}:${item.lineNumber}`,
      sourceId,
      date: String(record['日期'] || ''),
      time: String(record['時間'] || '').trim(),
      recordIndex,
      side,
      name: item.name,
      symbol: resolveStockSymbol(item.name),
      shares: item.shares,
      purchasePrice,
      costPrice,
      salePrice,
      amount: roundStockPrincipal(
        side === 'buy' ? purchasePrice || 0 : salePrice || 0,
        item.shares,
      ),
      sourceAmount: Math.round(convertAmountToTwd(record['金額'], record['幣別'])),
      account,
      ownership: getOwnership(account),
      lineNumber: item.lineNumber,
      note: String(record['備註'] || ''),
    };
  });

  return { trades, reasons: [] };
}

function isDividendIncomeRecord(record: RawRecord): boolean {
  if (String(record['分類'] || '') !== '投資收入') return false;
  const sub = String(record['子分類'] || '');
  const note = String(record['備註'] || '');
  if (sub === '股息') return true;
  if (/股息|配息/.test(note)) return true;
  // Legacy: 台積電 15股 5元
  if (/\d+(?:\.\d+)?\s*股\s+\d+(?:\.\d+)?\s*元/.test(note)) return true;
  return false;
}

function parseDividendRecord(
  record: RawRecord,
  lines: string[],
  rate: number,
): { dividends?: StockDividend[]; reasons: StockNoteIssueReason[] } {
  const parsed: Array<{
    name: string;
    shares: number;
    dividendPerShare: number;
    lineNumber: number;
  }> = [];
  const reasons = new Set<StockNoteIssueReason>();
  const sourceId = getSourceId(record);
  const account = String(record['收款(轉入)'] || '').trim();

  lines.forEach((line, index) => {
    if (!looksLikeDividendLine(line) && lines.length > 1) {
      reasons.add('unparsed_line');
      return;
    }

    const name = parseDividendName(line);
    const quantity = parseQuantity(line);
    const dividendPerShare = parseDividendPerShare(line);

    if (!isValidStockName(name)) reasons.add('missing_name');
    if (!quantity.shares) reasons.add('missing_shares');
    if (dividendPerShare === undefined) reasons.add('missing_dividend_per_share');

    if (!isValidStockName(name) || !quantity.shares || dividendPerShare === undefined) return;

    parsed.push({
      name,
      shares: quantity.shares,
      dividendPerShare,
      lineNumber: index + 1,
    });
  });

  if (parsed.length === 0 || parsed.length !== lines.length) {
    reasons.add('unparsed_line');
    return { reasons: Array.from(reasons) };
  }

  const expectedAmount = parsed.reduce(
    (sum, item) => sum + item.dividendPerShare * item.shares,
    0,
  );
  const sourceAmount = Math.round(convertAmountToTwd(record['金額'], record['幣別']));
  // Actual credited cash wins: withholding / bank fees can differ from shares × DPS.
  // Large disagreements are reported by buildPortfolio instead of dropping the dividend.

  const dividends = parsed.map(item => {
    const dividendPerShare = item.dividendPerShare * rate;
    return {
      id: `${sourceId}:${item.lineNumber}`,
      sourceId,
      date: String(record['日期'] || ''),
      name: item.name,
      symbol: resolveStockSymbol(item.name),
      shares: item.shares,
      dividendPerShare,
      amount: sourceAmount,
      expectedAmount: Math.round(dividendPerShare * item.shares * 100) / 100,
      account,
      ownership: getOwnership(account),
      lineNumber: item.lineNumber,
      note: String(record['備註'] || ''),
      project: String(record['專案'] || ''),
    };
  });

  // When one cash credit covers multiple lines, split amount proportionally.
  if (dividends.length > 1 && expectedAmount > 0) {
    dividends.forEach(item => {
      item.amount = Math.round((sourceAmount * (item.expectedAmount / expectedAmount)) * 100) / 100;
    });
  }

  return { dividends, reasons: [] };
}

function parseCorporateActionRecord(
  record: RawRecord,
  lines: string[],
  recordIndex: number,
): { trades?: StockTrade[]; reasons: StockNoteIssueReason[] } {
  const parsed: Array<{ name: string; shares: number; lineNumber: number }> = [];
  const reasons = new Set<StockNoteIssueReason>();
  const sourceId = getSourceId(record);
  const account = String(record['收款(轉入)'] || '').trim();
  const sourceAmount = Math.round(convertAmountToTwd(record['金額'], record['幣別']));

  lines.forEach((line, index) => {
    const name = parseName(line.replace(/(配股|股票股利|股利)/g, ' '));
    const quantity = parseQuantity(line);

    if (!isValidStockName(name)) reasons.add('missing_name');
    if (!quantity.shares) reasons.add('missing_shares');
    if (!isValidStockName(name) || !quantity.shares) return;

    parsed.push({ name, shares: quantity.shares, lineNumber: index + 1 });
  });

  if (parsed.length === 0 || parsed.length !== lines.length) {
    reasons.add('corporate_action');
    return { reasons: Array.from(reasons) };
  }

  return {
    trades: parsed.map(item => ({
      id: `${sourceId}:${item.lineNumber}`,
      sourceId,
      date: String(record['日期'] || ''),
      time: String(record['時間'] || '').trim(),
      recordIndex,
      side: 'buy',
      name: item.name,
      symbol: resolveStockSymbol(item.name),
      shares: item.shares,
      purchasePrice: 0,
      amount: 0,
      sourceAmount,
      account,
      ownership: getOwnership(account),
      lineNumber: item.lineNumber,
      note: String(record['備註'] || ''),
      corporateAction: true,
    })),
    reasons: [],
  };
}

function isFeeRecord(record: RawRecord): boolean {
  return String(record['分類'] || '') === '理財投資'
    && String(record['子分類'] || '') === '手續費';
}

function noteMatchKey(note: string): string {
  return normalizeStockNoteLines(note)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .join('|');
}

/** Note fingerprint pairs of name + share count so 2張 and 2000股 match the same purchase. */
function noteInstrumentPairs(note: string): string[] {
  return normalizeStockNoteLines(note)
    .map(line => {
      const name = parseName(line);
      const shares = parseQuantity(line).shares;
      return name && shares ? `${name}:${shares}` : '';
    })
    .filter(Boolean);
}

function noteInstrumentKey(note: string): string {
  return noteInstrumentPairs(note).sort().join('|');
}

/**
 * Attach separate 手續費 rows to same-day trades that share the same note.
 * Multi-line fees are split by traded principal; unmatched fees stay visible.
 */
function attachTradeFees(trades: StockTrade[], fees: StockFee[]): void {
  const tradesByNote = new Map<string, StockTrade[]>();
  const tradesByInstrument = new Map<string, StockTrade[]>();
  const tradesBySelfPair = new Map<string, StockTrade[]>();
  trades.forEach(trade => {
    const noteKey = `${trade.date}¦${noteMatchKey(trade.note)}`;
    tradesByNote.set(noteKey, [...(tradesByNote.get(noteKey) || []), trade]);

    const instrumentKey = noteInstrumentKey(trade.note);
    if (instrumentKey) {
      const key = `${trade.date}¦${instrumentKey}`;
      tradesByInstrument.set(key, [...(tradesByInstrument.get(key) || []), trade]);
    }

    const selfPair = `${trade.date}¦${trade.name}:${trade.shares}`;
    tradesBySelfPair.set(selfPair, [...(tradesBySelfPair.get(selfPair) || []), trade]);
  });

  fees.forEach(fee => {
    const noteKey = noteMatchKey(fee.note);
    const candidates = (noteKey ? tradesByNote.get(`${fee.date}¦${noteKey}`) : undefined)
      || (() => {
        const instrumentKey = noteInstrumentKey(fee.note);
        return instrumentKey
          ? tradesByInstrument.get(`${fee.date}¦${instrumentKey}`)
          : undefined;
      })()
      // A fee note may name only one line of a multi-symbol trade. Match by each
      // line's own name+shares, but only when every line resolves to one trade.
      || (() => {
        const pairs = noteInstrumentPairs(fee.note);
        if (pairs.length === 0) return undefined;
        const matched: StockTrade[] = [];
        for (const pair of pairs) {
          const lineTrades = tradesBySelfPair.get(`${fee.date}¦${pair}`) || [];
          if (lineTrades.length !== 1) return undefined;
          matched.push(lineTrades[0]);
        }
        return matched;
      })();
    if (!candidates || candidates.length === 0) return;

    // A fee is paid from one bank account; same-day notes can span personal and
    // shared brokerages. Narrow by ownership when the paying account is known,
    // and refuse to split when two securities accounts remain.
    let scoped = candidates;
    if (fee.account) {
      const sameOwnership = candidates.filter(trade => trade.ownership === fee.ownership);
      if (sameOwnership.length === 0) return;
      scoped = sameOwnership;
    }
    if (new Set(scoped.map(trade => trade.account)).size > 1) return;

    const total = scoped.reduce((sum, trade) => sum + Math.abs(trade.amount), 0);
    let allocated = 0;
    scoped.forEach((trade, index) => {
      const isLast = index === scoped.length - 1;
      const share = isLast
        ? fee.amount - allocated
        : total > 0
          ? Math.round(fee.amount * (Math.abs(trade.amount) / total))
          : Math.round(fee.amount / scoped.length);
      allocated += share;
      trade.fee = (trade.fee || 0) + share;
      fee.matchedTradeIds.push(trade.id);
    });
  });
}

interface NoteCashFlow {
  /** Cash/bank accounts that contributed to this note; >1 means ambiguous. */
  accounts: Set<string>;
  income: number;
  /** 理財投資/手續費 rows that already match the note. */
  manualFee: number;
  /** 理財投資/股票 rows: a capital loss or a fee/tax, decided per note below. */
  expenses: Array<{ amount: number; record: RawRecord }>;
}

function emptyCashFlow(): NoteCashFlow {
  return { accounts: new Set(), income: 0, manualFee: 0, expenses: [] };
}

/** Cash flows only pair inside one ownership; personal/shared never mix. */
function noteCashKey(date: string, noteKey: string, account: string): string {
  return `${date}¦${noteKey}¦${getOwnership(account)}`;
}

/**
 * A `理財投資/股票` expense is either a capital loss or the broker fee / securities
 * tax for the sale. Decide with the note itself: when note proceeds match
 * 轉帳 + 投資收入 the expense is a fee; when they match that minus the expense it is
 * a loss. Fee-like rows become `StockFee` so they enter cost/proceeds like 手續費.
 */
function convertFeeLikeStockExpenses(
  trades: StockTrade[],
  cashByNote: Map<string, NoteCashFlow>,
  noNoteExpenses: Array<{ amount: number; record: RawRecord }>,
  fees: StockFee[],
  capitalLosses: StockCapitalLoss[],
): void {
  const groupByNote = new Map<string, StockTrade[]>();
  trades.forEach(trade => {
    if (trade.side !== 'sell' || !(trade.sourceAmount > 0)) return;
    const noteKey = noteMatchKey(trade.note);
    if (!noteKey) return;
    const key = noteCashKey(trade.date, noteKey, trade.account);
    const group = groupByNote.get(key);
    if (group) group.push(trade);
    else groupByNote.set(key, [trade]);
  });

  const addFee = (record: RawRecord, amount: number) => {
    const account = String(record['付款(轉出)'] || '').trim();
    fees.push({
      id: `${getSourceId(record)}:fee`,
      sourceId: `${getSourceId(record)}:fee`,
      date: String(record['日期'] || ''),
      amount,
      note: String(record['備註'] || ''),
      account,
      ownership: getOwnership(account),
      matchedTradeIds: [],
    });
  };

  const addLoss = (record: RawRecord, amount: number, matchedTradeIds: string[]) => {
    const account = String(record['付款(轉出)'] || '').trim();
    capitalLosses.push({
      id: `${getSourceId(record)}:loss`,
      sourceId: `${getSourceId(record)}:loss`,
      date: String(record['日期'] || ''),
      amount,
      note: String(record['備註'] || ''),
      account,
      ownership: getOwnership(account),
      matchedTradeIds,
    });
  };

  noNoteExpenses.forEach(item => addFee(item.record, item.amount));

  cashByNote.forEach((flow, key) => {
    if (flow.expenses.length === 0) return;
    const group = groupByNote.get(key);
    if (!group) {
      // A 理財投資/股票 expense whose note matches no sell is still an
      // investment cash-out; keep it visible as an unmatched fee.
      flow.expenses.forEach(item => addFee(item.record, item.amount));
      return;
    }

    const total = flow.expenses.reduce((sum, item) => sum + item.amount, 0);
    if (!(total > 0)) return;

    const noteProceeds = group.reduce(
      (sum, trade) => sum + roundStockPrincipal(trade.salePrice || 0, trade.shares),
      0,
    );
    if (!(noteProceeds > 0)) return;

    const transfer = group[0].sourceAmount;
    const grossWithFee = transfer + flow.income;
    const grossAsLoss = grossWithFee - total;
    const tolerance = Math.max(2, Math.round(noteProceeds * 0.0005));
    const matchesFee = Math.abs(noteProceeds - grossWithFee) <= tolerance;
    const matchesLoss = Math.abs(noteProceeds - grossAsLoss) <= tolerance;
    const feeRate = total / noteProceeds;
    if (!matchesLoss && (matchesFee || feeRate <= 0.005)) {
      flow.expenses.forEach(item => addFee(item.record, item.amount));
    } else if (matchesLoss) {
      const matchedTradeIds = group.map(trade => trade.id);
      flow.expenses.forEach(item => addLoss(item.record, item.amount, matchedTradeIds));
    }
  });
}

/**
 * Compare each sell's note proceeds with the cash actually booked that day:
 * 轉帳（成本基礎）+ 投資收入/股票 − 理財投資/股票支出 − 手續費.
 * The residual stays on the trade so buildPortfolio can surface note typos without
 * turning the reconciliation into a second source of truth for P&L.
 */
function reconcileSellCash(
  trades: StockTrade[],
  cashByNote: Map<string, NoteCashFlow>,
): void {
  const groups = new Map<string, StockTrade[]>();
  trades.forEach(trade => {
    if (trade.side !== 'sell' || !(trade.sourceAmount > 0)) return;
    groups.set(trade.sourceId, [...(groups.get(trade.sourceId) || []), trade]);
  });

  groups.forEach(group => {
    const first = group[0];
    const noteKey = noteMatchKey(first.note);
    if (!noteKey) return;

    const cash = cashByNote.get(noteCashKey(first.date, noteKey, first.account));
    // One note across several brokerages cannot be assigned one cash movement.
    if (cash && cash.accounts.size > 1) return;
    const stockExpense = (cash?.expenses || []).reduce((sum, item) => sum + item.amount, 0);
    const fee = group.reduce((sum, trade) => sum + (trade.fee || 0), 0);
    const actual = first.sourceAmount
      + (cash?.income || 0)
      - stockExpense
      - (cash?.manualFee || 0);
    const noteProceeds = group.reduce(
      (sum, trade) => sum + roundStockPrincipal(trade.salePrice || 0, trade.shares),
      0,
    );
    if (noteProceeds <= 0) return;

    let allocated = 0;
    group.forEach((trade, index) => {
      const tradeNote = roundStockPrincipal(trade.salePrice || 0, trade.shares);
      const isLast = index === group.length - 1;
      const tradeCash = isLast
        ? actual - allocated
        : Math.round(actual * (tradeNote / noteProceeds));
      allocated += tradeCash;
      trade.cashProceeds = tradeCash;
      trade.cashDifference = Math.round(tradeNote - (trade.fee || 0) - tradeCash);
    });
  });
}

/** Side label for a record that cannot be converted because its currency has no rate. */
function unknownCurrencySide(record: RawRecord): StockNoteIssue['side'] {
  if (isFeeRecord(record)) return 'fee';
  if (String(record['分類'] || '') === '投資收入' && String(record['子分類'] || '') === '股票') {
    return 'cash';
  }
  if (isDividendIncomeRecord(record)) return 'dividend';
  return getTradeSide(record) || 'corporate_action';
}

/** Derive tradable stock activity and an actionable note audit from AndroMoney records. */
export function deriveStockData(records: RawRecord[]): StockDataResult {
  const trades: StockTrade[] = [];
  const dividends: StockDividend[] = [];
  const fees: StockFee[] = [];
  const capitalLosses: StockCapitalLoss[] = [];
  const issues: StockNoteIssue[] = [];
  const cashByNote = new Map<string, NoteCashFlow>();
  const noNoteExpenses: Array<{ amount: number; record: RawRecord }> = [];

  records.forEach((record, recordIndex) => {
    if (String(record['分類'] || '') === 'SYSTEM') return;

    const note = String(record['備註'] || '');
    const lines = normalizeStockNoteLines(note);
    const category = String(record['分類'] || '');
    const subcategory = String(record['子分類'] || '');
    const noteKey = noteMatchKey(note);
    const date = String(record['日期'] || '');
    const cashKeyFor = (account: string) => (noteKey ? noteCashKey(date, noteKey, account) : null);
    const currency = resolveExchangeRate(record['幣別']);
    const rate = currency.known ? currency.rate : 0;
    const isBaseRecord = (category === '投資收入'
      && (subcategory === '股票' || isDividendIncomeRecord(record) || subcategory === '公司配股'))
      || (category === '理財投資' && (subcategory === '股票' || subcategory === '手續費'));
    // Unknown currencies must not pass through as if they were TWD.
    if (!currency.known && (isBaseRecord || Boolean(getTradeSide(record)))) {
      issues.push(makeIssue(record, unknownCurrencySide(record), ['unknown_currency'], note));
      return;
    }

    if (category === '投資收入' && subcategory === '股票') {
      const account = String(record['收款(轉入)'] || '').trim();
      const cashKey = cashKeyFor(account);
      if (cashKey) {
        const entry = cashByNote.get(cashKey) || emptyCashFlow();
        entry.accounts.add(account);
        entry.income += Math.round(convertAmountToTwd(record['金額'], record['幣別']));
        cashByNote.set(cashKey, entry);
      }
    } else if (category === '理財投資' && subcategory === '股票') {
      const amount = Math.abs(Math.round(convertAmountToTwd(record['金額'], record['幣別'])));
      if (amount > 0) {
        const account = String(record['付款(轉出)'] || '').trim();
        const cashKey = cashKeyFor(account);
        if (cashKey) {
          const entry = cashByNote.get(cashKey) || emptyCashFlow();
          entry.accounts.add(account);
          entry.expenses.push({ amount, record });
          cashByNote.set(cashKey, entry);
        } else {
          noNoteExpenses.push({ amount, record });
        }
      }
    }

    if (isFeeRecord(record)) {
      const account = String(record['付款(轉出)'] || '').trim();
      const amount = Math.abs(Math.round(convertAmountToTwd(record['金額'], record['幣別'])));
      const cashKey = cashKeyFor(account);
      if (cashKey) {
        const entry = cashByNote.get(cashKey) || emptyCashFlow();
        entry.accounts.add(account);
        entry.manualFee += amount;
        cashByNote.set(cashKey, entry);
      }
      fees.push({
        id: getSourceId(record),
        sourceId: getSourceId(record),
        date: String(record['日期'] || ''),
        amount,
        note,
        account,
        ownership: getOwnership(account),
        matchedTradeIds: [],
      });
      return;
    }

    if (isDividendIncomeRecord(record)) {
      if (lines.length === 0) {
        issues.push(makeIssue(record, 'dividend', ['missing_note']));
        return;
      }
      const parsed = parseDividendRecord(record, lines, rate);
      if (parsed.dividends) {
        dividends.push(...parsed.dividends);
        return;
      }
      issues.push(makeIssue(record, 'dividend', parsed.reasons, lines.join('\n')));
      return;
    }

    const side = getTradeSide(record);

    if (!side) {
      const securitiesAccount = String(record['收款(轉入)'] || '').trim()
        || String(record['付款(轉出)'] || '').trim();
      const isCorporateAction = String(record['子分類'] || '') === '公司配股'
        && isSecuritiesAccount(String(record['收款(轉入)'] || ''))
        && !NON_TRADE_SECURITIES_ACCOUNTS.has(String(record['收款(轉入)'] || ''));
      if (
        isSecuritiesAccount(securitiesAccount)
        && !NON_TRADE_SECURITIES_ACCOUNTS.has(securitiesAccount)
        && UNSUPPORTED_CORPORATE_ACTION.test(`${subcategory} ${note}`)
      ) {
        // Splits / capital reductions / rights issues change shares by a ratio we
        // cannot derive from the note; flag instead of booking a zero-cost lot.
        issues.push(makeIssue(record, 'corporate_action', ['unsupported_corporate_action']));
        return;
      }
      if (isCorporateAction) {
        if (lines.length === 0) {
          issues.push(makeIssue(record, 'corporate_action', ['corporate_action']));
          return;
        }
        const parsed = parseCorporateActionRecord(record, lines, recordIndex);
        if (parsed.trades) {
          trades.push(...parsed.trades);
          return;
        }
        issues.push(makeIssue(record, 'corporate_action', parsed.reasons, lines.join('\n')));
      }
      return;
    }

    if (lines.length === 0) {
      issues.push(makeIssue(record, side, ['missing_note']));
      return;
    }

    const parsed = parseRecordLines(record, side, lines, recordIndex, rate);
    if (parsed.trades) {
      trades.push(...parsed.trades);
      return;
    }

    issues.push(makeIssue(record, side, parsed.reasons, lines.join('\n')));
  });

  convertFeeLikeStockExpenses(trades, cashByNote, noNoteExpenses, fees, capitalLosses);
  attachTradeFees(trades, fees);
  reconcileSellCash(trades, cashByNote);

  return { trades, dividends, fees, capitalLosses, issues };
}
