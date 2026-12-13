/** 股票備註解析、代號解析、本金捨去。 */
import type { StockDividend, StockNoteIssueReason, StockTrade } from './stockTradeTypes';

/**
 * Offline / short-name overrides for note text that does not match FinMind stock_name.
 * Prefer syncing TaiwanStockInfo via stockInfoService for the full market list.
 */
export const STOCK_NAME_ALIASES: Record<string, string> = {
  台積電: '2330',
  鴻海: '2317',
  聯發科: '2454',
  聯電: '2303',
  玉山金: '2884',
  兆豐金: '2886',
  長榮航: '2618',
  台達電: '2308',
  友達: '2409',
  群創: '3481',
  景碩: '3189',
  尖點: '8021',
  元大台灣50: '0050',
  台灣50: '0050',
  國泰20年美債: '00687B',
  國泰美債: '00687B',
  美債: '00687B',
};

/** TWSE/TPEx ticker written directly in the note (e.g. 0050, 00687B). */
const TICKER_PATTERN = /^[0-9]{4,6}[A-Za-z]?$/i;

export function isValidStockName(name: string): boolean {
  if (!name) return false;
  if (TICKER_PATTERN.test(name)) return true;
  return /[\u4e00-\u9fffA-Za-z]/.test(name);
}

/** Resolve a note stock name to a ticker: aliases first, then FinMind name map. */
export function resolveStockSymbol(
  name: string,
  infoByName?: Record<string, string>,
): string | undefined {
  const trimmed = stripInvisibleChars(name);
  if (!trimmed) return undefined;
  if (TICKER_PATTERN.test(trimmed)) return trimmed.toUpperCase();
  return STOCK_NAME_ALIASES[trimmed] || infoByName?.[trimmed] || undefined;
}

/** Attach / refresh symbols on parsed trades using the latest name map. */
export function withResolvedSymbols(
  trades: StockTrade[],
  infoByName?: Record<string, string>,
): StockTrade[] {
  return trades.map(trade => ({
    ...trade,
    symbol: resolveStockSymbol(trade.name, infoByName) || trade.symbol,
  }));
}

/** Attach / refresh symbols on parsed dividends using the latest name map. */
export function withResolvedDividendSymbols(
  dividends: StockDividend[],
  infoByName?: Record<string, string>,
): StockDividend[] {
  return dividends.map(dividend => ({
    ...dividend,
    symbol: resolveStockSymbol(dividend.name, infoByName) || dividend.symbol,
  }));
}

export const BUY_FORMAT = '鴻海 250 100股（或 0050 84.2 500股）';
export const SELL_FORMAT = '鴻海 240->255 100股（或 0050 80->84.2 500股）';
export const CORPORATE_ACTION_FORMAT = '鴻海 配股 100股';
export const DIVIDEND_FORMAT = '名稱 股息 每股股利 股數股';
const SELL_PRICE_PATTERN = /([0-9]+(?:\.[0-9]+)?)\s*(?:->|→|=>)\s*([0-9]+(?:\.[0-9]+)?)/i;

export function dividendExpectedFormat(note: string): string {
  const firstLine = normalizeStockNoteLines(note)[0] || '';
  const name = parseDividendName(firstLine);
  if (name && /[\u4e00-\u9fffA-Za-z]/.test(name)) {
    return `${name} 股息 5 51股`;
  }
  return DIVIDEND_FORMAT;
}

export interface ParsedStockLine {
  name: string;
  shares: number;
  purchasePrice?: number;
  costPrice?: number;
  salePrice?: number;
  lineNumber: number;
}

export interface ParsedPrices {
  purchasePrice?: number;
  costPrice?: number;
  salePrice?: number;
}

export interface ParsedRecord {
  trades?: StockTrade[];
  reasons: StockNoteIssueReason[];
}

const CHINESE_DIGITS: Record<string, number> = {
  零: 0,
  一: 1,
  二: 2,
  兩: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
};

const QUANTITY_PATTERN = /(([一二兩三四五六七八九十百千]+)張|([0-9]+(?:\.[0-9]+)?)\s*(?:張|股|故))/i;

function chineseNumberToInteger(input: string): number | null {
  if (/^\d+$/.test(input)) return Number(input);

  let total = 0;
  let current = 0;

  for (const char of input) {
    if (char in CHINESE_DIGITS) {
      current = CHINESE_DIGITS[char];
      continue;
    }
    if (char === '十') {
      total += (current || 1) * 10;
      current = 0;
      continue;
    }
    if (char === '百') {
      total += (current || 1) * 100;
      current = 0;
      continue;
    }
    if (char === '千') {
      total += (current || 1) * 1000;
      current = 0;
      continue;
    }
    return null;
  }

  return total + current;
}

/** Strip invisible prefixes that break exact name→symbol matching (e.g. ZWSP from mobile keyboards). */
export function stripInvisibleChars(value: string): string {
  return String(value || '')
    .replace(/[\u200B-\u200D\uFEFF\u2060]/g, '')
    .trim();
}

export function normalizeStockNoteLines(note: string): string[] {
  return String(note || '')
    .replace(/\r\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\s+n\s+/gi, '\n')
    .split('\n')
    .map(line => stripInvisibleChars(line))
    .filter(Boolean)
    .filter(line => !/^發票號碼[:：]/.test(line) && !/^商家[:：]/.test(line));
}

export function parseQuantity(line: string): { shares?: number } {
  const match = line.match(QUANTITY_PATTERN);
  if (!match) return {};

  const text = match[0].replace(/\s+/g, '');
  if (text.endsWith('張')) {
    const value = chineseNumberToInteger(text.slice(0, -1));
    return value && value > 0 ? { shares: value * 1000 } : {};
  }

  const value = Number(text.replace(/(股|故)$/i, ''));
  return Number.isFinite(value) && value > 0 ? { shares: value } : {};
}

function stripTradePrefix(line: string): string {
  return line.replace(/^(買入|賣出|買|賣)\s*[:：]?\s*/, '');
}

/**
 * Name may be a ticker (0050) or include trailing digits (元大台灣50).
 * Strip qty / sell arrow / trailing buy price first, then treat the rest as the name.
 */
export function parseName(line: string): string {
  const rest = stripTradePrefix(line)
    .replace(QUANTITY_PATTERN, ' ')
    .replace(SELL_PRICE_PATTERN, ' ')
    .replace(/賣出/g, ' ')
    // Buy price is the last number token; names like 元大台灣50 keep their digits.
    .replace(/\s+[0-9]+(?:\.[0-9]+)?\s*$/, ' ');
  return stripInvisibleChars(rest.replace(/[：:，,、|]/g, ''));
}

export function parseSellPrices(line: string): { costPrice?: number; salePrice?: number } {
  const match = line.match(SELL_PRICE_PATTERN);
  if (!match) return {};

  const costPrice = Number(match[1]);
  const salePrice = Number(match[2]);
  if (!Number.isFinite(costPrice) || !Number.isFinite(salePrice)) return {};
  return { costPrice, salePrice };
}

export function parseBuyPrice(line: string): { purchasePrice?: number } {
  const withoutQuantity = stripTradePrefix(line)
    .replace(QUANTITY_PATTERN, '')
    .replace(/賣出/g, '');
  const numbers = withoutQuantity.match(/[0-9]+(?:\.[0-9]+)?/g) || [];
  // Last number is the price so names like 元大台灣50 / tickers like 0050 still work.
  if (numbers.length === 0) return {};

  const purchasePrice = Number(numbers[numbers.length - 1]);
  return Number.isFinite(purchasePrice) ? { purchasePrice } : {};
}

export function amountTolerance(amount: number): number {
  return Math.max(1, Math.abs(amount) * 0.005);
}

/**
 * Broker-style TWD 成交價金: 元以下無條件捨去
 * (matches Taiwan broker / 零股交割, e.g. 251.5×21 → 5281, not 5282).
 */
export function roundStockPrincipal(price: number, shares: number): number {
  if (!Number.isFinite(price) || !Number.isFinite(shares)) return 0;
  return Math.floor(price * shares);
}

export function looksLikeDividendLine(line: string): boolean {
  return /股息|配息/.test(line)
    || /\d+(?:\.\d+)?\s*股\s+\d+(?:\.\d+)?\s*元/.test(line);
}

export function parseDividendPerShare(line: string): number | undefined {
  const legacy = line.match(/(\d+(?:\.\d+)?)\s*股\s+(\d+(?:\.\d+)?)\s*元/);
  if (legacy) {
    const dps = Number(legacy[2]);
    return Number.isFinite(dps) ? dps : undefined;
  }

  const stripped = stripTradePrefix(line)
    .replace(/(股息|配息)/g, ' ')
    .replace(QUANTITY_PATTERN, ' ')
    .replace(/元/g, ' ');
  const numbers = stripped.match(/[0-9]+(?:\.[0-9]+)?/g) || [];
  if (numbers.length === 0) return undefined;
  // Last number is DPS so names like 元大台灣50 still parse.
  const dps = Number(numbers[numbers.length - 1]);
  return Number.isFinite(dps) ? dps : undefined;
}

export function parseDividendName(line: string): string {
  const legacy = line.match(/^(.+?)\s+\d+(?:\.\d+)?\s*股\s+\d+(?:\.\d+)?\s*元/);
  if (legacy) {
    return legacy[1].replace(/[：:，,、|]/g, '').trim();
  }
  return parseName(
    stripTradePrefix(line).replace(/(股息|配息)/g, ' '),
  );
}

export function dividendAmountTolerance(amount: number): number {
  // Allow small bank/fee deltas common on cash dividends.
  return Math.max(15, Math.abs(amount) * 0.01);
}
