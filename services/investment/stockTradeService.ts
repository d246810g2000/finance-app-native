import { RawRecord } from '../../types';
import {
  ACCOUNT_CATEGORIES,
  PERSONAL_ACCOUNT_CATEGORIES,
  SHARED_ACCOUNT_CATEGORIES,
  SHARED_ACCOUNTS,
} from '../../config/constants';
import type {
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

export type {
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
  side: StockTradeSide | 'corporate_action' | 'dividend',
  reasons: StockNoteIssueReason[],
  note = '',
): StockNoteIssue {
  const expectedFormat = side === 'sell'
    ? SELL_FORMAT
    : side === 'dividend'
      ? dividendExpectedFormat(note)
      : side === 'corporate_action'
        ? CORPORATE_ACTION_FORMAT
        : BUY_FORMAT;
  return {
    id: getSourceId(record),
    sourceId: getSourceId(record),
    date: String(record['日期'] || ''),
    side,
    amount: Number(record['金額'] || 0) || 0,
    account: side === 'corporate_action' || side === 'dividend'
      ? String(record['收款(轉入)'] || '').trim()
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
  const trades = parsed.map(item => ({
    id: `${sourceId}:${item.lineNumber}`,
    sourceId,
    date: String(record['日期'] || ''),
    time: String(record['時間'] || '').trim(),
    recordIndex,
    side,
    name: item.name,
    symbol: resolveStockSymbol(item.name),
    shares: item.shares,
    purchasePrice: item.purchasePrice,
    costPrice: item.costPrice,
    salePrice: item.salePrice,
    amount: roundStockPrincipal(
      side === 'buy' ? item.purchasePrice || 0 : item.salePrice || 0,
      item.shares,
    ),
    sourceAmount,
    account,
    ownership: getOwnership(account),
    lineNumber: item.lineNumber,
    note: String(record['備註'] || ''),
  }));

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
  const sourceAmount = Number(record['金額'] || 0) || 0;
  // Actual credited cash wins: withholding / bank fees can differ from shares × DPS.
  // Large disagreements are reported by buildPortfolio instead of dropping the dividend.

  const dividends = parsed.map(item => ({
    id: `${sourceId}:${item.lineNumber}`,
    sourceId,
    date: String(record['日期'] || ''),
    name: item.name,
    symbol: resolveStockSymbol(item.name),
    shares: item.shares,
    dividendPerShare: item.dividendPerShare,
    amount: sourceAmount,
    expectedAmount: Math.round(item.dividendPerShare * item.shares * 100) / 100,
    account,
    ownership: getOwnership(account),
    lineNumber: item.lineNumber,
    note: String(record['備註'] || ''),
    project: String(record['專案'] || ''),
  }));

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
  const sourceAmount = Number(record['金額'] || 0) || 0;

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

/** Note fingerprint of name + share count so 2張 and 2000股 match the same purchase. */
function noteInstrumentKey(note: string): string {
  return normalizeStockNoteLines(note)
    .map(line => {
      const name = parseName(line);
      const shares = parseQuantity(line).shares;
      return name && shares ? `${name}:${shares}` : '';
    })
    .filter(Boolean)
    .sort()
    .join('|');
}

/**
 * Attach separate 手續費 rows to same-day trades that share the same note.
 * Multi-line fees are split by traded principal; unmatched fees stay visible.
 */
function attachTradeFees(trades: StockTrade[], fees: StockFee[]): void {
  const tradesByNote = new Map<string, StockTrade[]>();
  const tradesByInstrument = new Map<string, StockTrade[]>();
  trades.forEach(trade => {
    const noteKey = `${trade.date}¦${noteMatchKey(trade.note)}`;
    tradesByNote.set(noteKey, [...(tradesByNote.get(noteKey) || []), trade]);

    const instrumentKey = noteInstrumentKey(trade.note);
    if (instrumentKey) {
      const key = `${trade.date}¦${instrumentKey}`;
      tradesByInstrument.set(key, [...(tradesByInstrument.get(key) || []), trade]);
    }
  });

  fees.forEach(fee => {
    const noteKey = noteMatchKey(fee.note);
    const candidates = (noteKey ? tradesByNote.get(`${fee.date}¦${noteKey}`) : undefined)
      || (() => {
        const instrumentKey = noteInstrumentKey(fee.note);
        return instrumentKey
          ? tradesByInstrument.get(`${fee.date}¦${instrumentKey}`)
          : undefined;
      })();
    if (!candidates || candidates.length === 0) return;

    const total = candidates.reduce((sum, trade) => sum + Math.abs(trade.amount), 0);
    let allocated = 0;
    candidates.forEach((trade, index) => {
      const isLast = index === candidates.length - 1;
      const share = isLast
        ? fee.amount - allocated
        : total > 0
          ? Math.round(fee.amount * (Math.abs(trade.amount) / total))
          : Math.round(fee.amount / candidates.length);
      allocated += share;
      trade.fee = (trade.fee || 0) + share;
      fee.matchedTradeIds.push(trade.id);
    });
  });
}

/** Derive tradable stock activity and an actionable note audit from AndroMoney records. */
export function deriveStockData(records: RawRecord[]): StockDataResult {
  const trades: StockTrade[] = [];
  const dividends: StockDividend[] = [];
  const fees: StockFee[] = [];
  const issues: StockNoteIssue[] = [];

  records.forEach((record, recordIndex) => {
    if (String(record['分類'] || '') === 'SYSTEM') return;

    const note = String(record['備註'] || '');
    const lines = normalizeStockNoteLines(note);

    if (isFeeRecord(record)) {
      const account = String(record['付款(轉出)'] || '').trim();
      fees.push({
        id: getSourceId(record),
        sourceId: getSourceId(record),
        date: String(record['日期'] || ''),
        amount: Math.abs(Number(record['金額'] || 0) || 0),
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
      const parsed = parseDividendRecord(record, lines);
      if (parsed.dividends) {
        dividends.push(...parsed.dividends);
        return;
      }
      issues.push(makeIssue(record, 'dividend', parsed.reasons, lines.join('\n')));
      return;
    }

    const side = getTradeSide(record);

    if (!side) {
      const isCorporateAction = String(record['子分類'] || '') === '公司配股'
        && isSecuritiesAccount(String(record['收款(轉入)'] || ''))
        && !NON_TRADE_SECURITIES_ACCOUNTS.has(String(record['收款(轉入)'] || ''));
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

    const parsed = parseRecordLines(record, side, lines, recordIndex);
    if (parsed.trades) {
      trades.push(...parsed.trades);
      return;
    }

    issues.push(makeIssue(record, side, parsed.reasons, lines.join('\n')));
  });

  attachTradeFees(trades, fees);

  return { trades, dividends, fees, issues };
}
