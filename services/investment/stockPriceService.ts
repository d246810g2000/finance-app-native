import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';

export interface StockPriceQuote {
  symbol: string;
  date: string;
  close: number;
}

/** A cash dividend event used to put historical closes on a total-return basis. */
export interface StockDividendAdjustment {
  /** Ex-dividend date (YYYYMMDD); closes strictly before it are adjusted. */
  date: string;
  /** Cash dividend per share in TWD. */
  cashPerShare: number;
  /** `(previous close − cash dividend) / previous close`, between 0 and 1. */
  factor: number;
}

/** Per-symbol sync bookkeeping: lets the app retry only what actually failed. */
export interface StockPriceMeta {
  /** Last network attempt (success or failure). */
  lastAttemptAt: string;
  /** Last successful fetch. */
  lastSuccessAt?: string;
  /** Newest quote date present for this symbol. */
  lastQuoteDate?: string;
  /** Last failure message; cleared after a success. */
  lastError?: string;
  /** Consecutive failed attempts. */
  failureCount: number;
  /** Earliest trade date this symbol's history has been requested for. */
  backfillFrom?: string;
  /** Earliest date covered by stored dividend adjustments. */
  adjustmentFrom?: string;
  adjustmentLastAttemptAt?: string;
  adjustmentLastSuccessAt?: string;
  /** Set when dividend history failed; the stock falls back to raw closes until retried. */
  adjustmentError?: string;
}

export interface StockPriceCache {
  version: 1 | 2 | 3 | 4;
  syncedAt: string | null;
  /** Raw closes; FIFO costs, realized P&L and current valuation always use these. */
  prices: Record<string, Record<string, number>>;
  /**
   * Cash dividend adjustment events per symbol. A present array (even empty)
   * means dividend history is covered for that symbol; absent keys stay raw.
   */
  adjustments?: Record<string, StockDividendAdjustment[]>;
  /** Absent on legacy caches until the next sync upgrades the file. */
  meta?: Record<string, StockPriceMeta>;
}

export interface StockPriceSyncResult {
  cache: StockPriceCache;
  errors: string[];
  updatedSymbols: string[];
  failedSymbols: string[];
  skippedSymbols: string[];
}

export interface StockQuoteFreshness {
  symbol: string;
  latestDate?: string;
  lastAttemptAt?: string;
  lastError?: string;
  failureCount: number;
  hasQuote: boolean;
  /** The newest cached close is older than the freshness window. */
  stale: boolean;
  /** Calendar days between the newest close and today. */
  daysOld: number | null;
}

export interface StockQuoteFreshnessSummary {
  total: number;
  priced: number;
  missing: number;
  stale: number;
  failed: number;
  staleSymbols: string[];
  missingSymbols: string[];
  failedSymbols: string[];
  failures: Array<{ symbol: string; message: string }>;
}

export const DEFAULT_STALE_QUOTE_DAYS = 10;

const CACHE_FILE_NAME = 'stock_daily_prices.json';
const API_BASE = 'https://api.finmindtrade.com/api/v4/data';
const dateIndexCache = new WeakMap<StockPriceCache, Map<string, string[]>>();

export function createEmptyStockPriceCache(): StockPriceCache {
  return { version: 4, syncedAt: null, prices: {}, adjustments: {}, meta: {} };
}

export function toCacheDate(value: Date): string {
  return `${value.getFullYear()}${String(value.getMonth() + 1).padStart(2, '0')}${String(value.getDate()).padStart(2, '0')}`;
}

function toApiDate(value: Date): string {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
}

function isCache(value: unknown): value is StockPriceCache {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<StockPriceCache>;
  return (candidate.version === 1 || candidate.version === 2 || candidate.version === 3 || candidate.version === 4)
    && typeof candidate.prices === 'object'
    && candidate.prices !== null;
}

export function mergeStockPriceCache(
  cache: StockPriceCache,
  quotes: StockPriceQuote[],
  syncedAt = new Date(),
  meta: Record<string, StockPriceMeta> = {},
  adjustments: Record<string, StockDividendAdjustment[]> = {},
): StockPriceCache {
  const prices = { ...cache.prices };

  quotes.forEach(quote => {
    if (!quote.symbol || !/^\d{8}$/.test(quote.date) || !Number.isFinite(quote.close) || quote.close <= 0) return;
    prices[quote.symbol] = {
      ...(prices[quote.symbol] || {}),
      [quote.date]: quote.close,
    };
  });

  const mergedAdjustments = { ...(cache.adjustments || {}) };
  Object.entries(adjustments).forEach(([symbol, events]) => {
    mergedAdjustments[symbol] = [...events]
      .filter(event => (
        /^\d{8}$/.test(event.date)
        && Number.isFinite(event.factor)
        && event.factor > 0
        && event.factor <= 1
      ))
      .sort((left, right) => left.date.localeCompare(right.date));
  });

  return {
    version: 4,
    syncedAt: syncedAt.toISOString(),
    prices,
    adjustments: mergedAdjustments,
    meta: { ...(cache.meta || {}), ...meta },
  };
}

function getDateIndex(cache: StockPriceCache, symbol: string): string[] {
  let index = dateIndexCache.get(cache);
  if (!index) {
    index = new Map<string, string[]>();
    dateIndexCache.set(cache, index);
  }
  const cachedDates = index.get(symbol);
  if (cachedDates) return cachedDates;
  const dates = Object.keys(cache.prices[symbol] || {}).sort();
  index.set(symbol, dates);
  return dates;
}

function datesOnOrBefore(cache: StockPriceCache, symbol: string, maxDate: string): string[] {
  return getDateIndex(cache, symbol).filter(date => date <= maxDate);
}

function cacheDateToTime(value: string): number | null {
  if (!/^\d{8}$/.test(value)) return null;
  return new Date(
    Number(value.slice(0, 4)),
    Number(value.slice(4, 6)) - 1,
    Number(value.slice(6, 8)),
  ).getTime();
}

function isSameCacheDate(iso: string | undefined, today: Date): boolean {
  if (!iso) return false;
  const date = new Date(iso);
  return !Number.isNaN(date.getTime()) && toCacheDate(date) === toCacheDate(today);
}

/**
 * Freshness is evaluated per held symbol. A quote is stale when its newest close
 * is older than `staleAfterDays`; long holidays stay inside the default window.
 */
export function getQuoteFreshness(
  cache: StockPriceCache,
  symbols: string[],
  options: { today?: Date; staleAfterDays?: number } = {},
): StockQuoteFreshness[] {
  const today = options.today || new Date();
  const staleAfterDays = options.staleAfterDays ?? DEFAULT_STALE_QUOTE_DAYS;
  const maxDate = toCacheDate(today);
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();

  return Array.from(new Set(symbols.filter(Boolean))).map(symbol => {
    const dates = datesOnOrBefore(cache, symbol, maxDate);
    const latestDate = dates[dates.length - 1];
    const meta = cache.meta?.[symbol];
    const quoteTime = latestDate ? cacheDateToTime(latestDate) : null;
    const daysOld = quoteTime === null
      ? null
      : Math.max(0, Math.round((todayStart - quoteTime) / 86_400_000));

    return {
      symbol,
      latestDate,
      lastAttemptAt: meta?.lastAttemptAt,
      lastError: meta?.lastError,
      failureCount: meta?.failureCount ?? 0,
      hasQuote: Boolean(latestDate),
      stale: Boolean(latestDate) && daysOld !== null && daysOld > staleAfterDays,
      daysOld,
    };
  });
}

export function summarizeQuoteFreshness(
  cache: StockPriceCache,
  symbols: string[],
  options: { today?: Date; staleAfterDays?: number } = {},
): StockQuoteFreshnessSummary {
  const rows = getQuoteFreshness(cache, symbols, options);
  const stale = rows.filter(row => row.stale);
  const missing = rows.filter(row => !row.hasQuote);
  const failed = rows.filter(row => row.failureCount > 0);

  return {
    total: rows.length,
    priced: rows.length - missing.length,
    missing: missing.length,
    stale: stale.length,
    failed: failed.length,
    staleSymbols: stale.map(row => row.symbol),
    missingSymbols: missing.map(row => row.symbol),
    failedSymbols: failed.map(row => row.symbol),
    failures: failed.map(row => ({
      symbol: row.symbol,
      message: row.lastError || '同步失敗',
    })),
  };
}

/**
 * Only refetch what is missing, failed, or was not attempted today. A successful
 * intraday fetch is left alone so opening the page repeatedly does not hit FinMind.
 */
export function getSymbolsNeedingSync(
  cache: StockPriceCache,
  symbols: string[],
  today = new Date(),
  force = false,
  earliestYmd?: string,
): string[] {
  const uniqueSymbols = Array.from(new Set(symbols.filter(Boolean)));
  if (force || cache.version < 4) return uniqueSymbols;

  return uniqueSymbols.filter(symbol => {
    const meta = cache.meta?.[symbol];
    const hasPrices = Object.keys(cache.prices[symbol] || {}).length > 0;
    if (!hasPrices || !meta?.lastAttemptAt) return true;
    if (meta.failureCount > 0) return true;
    if (meta.adjustmentError) return true;
    // Still backfilling old trades even if today's recent prices succeeded.
    if (earliestYmd && (!meta.backfillFrom || meta.backfillFrom > earliestYmd)) return true;
    if (earliestYmd && (!meta.adjustmentFrom || meta.adjustmentFrom > earliestYmd)) return true;
    return !isSameCacheDate(meta.lastAttemptAt, today);
  });
}

export async function loadStockPriceCache(): Promise<StockPriceCache> {
  try {
    const parsed = await readStoredJson<StockPriceCache>(CACHE_FILE_NAME);
    return parsed && isCache(parsed) ? parsed : createEmptyStockPriceCache();
  } catch (error) {
    console.warn('Failed to load stock price cache', error);
    return createEmptyStockPriceCache();
  }
}

async function saveStockPriceCache(cache: StockPriceCache): Promise<void> {
  await writeStoredJson(CACHE_FILE_NAME, cache);
}

/** Get the last close on or before `ymd` (YYYYMMDD). */
export function getQuoteOnOrBefore(
  cache: StockPriceCache,
  symbol: string,
  ymd: string,
): StockPriceQuote | undefined {
  const dates = datesOnOrBefore(cache, symbol, ymd);
  const date = dates[dates.length - 1];
  if (!date) return undefined;
  return { symbol, date, close: cache.prices[symbol][date] };
}

/** True when dividend history for this symbol was fetched and is usable. */
export function hasDividendAdjustmentCoverage(
  cache: StockPriceCache | null | undefined,
  symbol: string | undefined,
): boolean {
  if (!cache || !symbol || !cache.adjustments) return false;
  if (cache.meta?.[symbol]?.adjustmentError) return false;
  return Array.isArray(cache.adjustments[symbol]);
}

/**
 * Cumulative factor for ex-dates strictly after `fromExclusiveYmd` and on or
 * before `throughYmd`. Returns 1 for symbols without adjustment coverage.
 */
export function getDividendAdjustmentFactor(
  cache: StockPriceCache | null | undefined,
  symbol: string | undefined,
  fromExclusiveYmd: string,
  throughYmd: string,
): number {
  if (!hasDividendAdjustmentCoverage(cache, symbol)) return 1;
  const events = cache!.adjustments![symbol!] || [];
  return events.reduce((factor, event) => (
    event.date > fromExclusiveYmd
    && event.date <= throughYmd
    && Number.isFinite(event.factor)
    && event.factor > 0
    && event.factor <= 1
      ? factor * event.factor
      : factor
  ), 1);
}

/** Put a raw historical quote on the total-return basis of `throughYmd`. */
export function adjustQuoteForReturn(
  cache: StockPriceCache | null | undefined,
  symbol: string | undefined,
  quote: StockPriceQuote,
  throughYmd: string,
): StockPriceQuote {
  const factor = getDividendAdjustmentFactor(cache, symbol, quote.date, throughYmd);
  return factor === 1 ? quote : { ...quote, close: quote.close * factor };
}

/** True when a cash dividend paid on `paymentDate` is already in adjusted prices. */
export function isDividendEmbeddedInAdjustedPrices(
  cache: StockPriceCache | null | undefined,
  symbol: string | undefined,
  paymentDate: string,
): boolean {
  if (!hasDividendAdjustmentCoverage(cache, symbol)) return false;
  const events = cache!.adjustments![symbol!] || [];
  return events.some(event => event.date <= paymentDate);
}

/** Get the last raw close on or before `ymd`, optionally adjusted to `throughYmd`. */
export function getAdjustedQuoteOnOrBefore(
  cache: StockPriceCache,
  symbol: string,
  ymd: string,
  throughYmd = ymd,
): StockPriceQuote | undefined {
  const quote = getQuoteOnOrBefore(cache, symbol, ymd);
  if (!quote) return undefined;
  return adjustQuoteForReturn(cache, symbol, quote, throughYmd);
}

export function getLatestQuotes(
  cache: StockPriceCache,
  symbols: string[],
  today = new Date(),
): Record<string, StockPriceQuote> {
  const maxDate = toCacheDate(today);
  const result: Record<string, StockPriceQuote> = {};

  symbols.forEach(symbol => {
    const dates = datesOnOrBefore(cache, symbol, maxDate);
    const latest = dates[dates.length - 1];
    if (!latest) return;

    result[symbol] = {
      symbol,
      date: latest,
      close: cache.prices[symbol][latest],
    };
  });

  return result;
}

export function getPreviousQuotes(
  cache: StockPriceCache,
  symbols: string[],
  today = new Date(),
): Record<string, StockPriceQuote> {
  const maxDate = toCacheDate(today);
  const result: Record<string, StockPriceQuote> = {};

  symbols.forEach(symbol => {
    const dates = datesOnOrBefore(cache, symbol, maxDate);
    const previous = dates[dates.length - 2];
    if (!previous) return;

    result[symbol] = {
      symbol,
      date: previous,
      close: cache.prices[symbol][previous],
    };
  });

  return result;
}

async function fetchFinMindRows(
  url: string,
  options: { timeoutMs: number; retries: number },
): Promise<any[]> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= options.retries; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), options.timeoutMs);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const payload = await response.json();
      if (payload?.status !== 200 || payload?.msg !== 'success' || !Array.isArray(payload.data)) {
        throw new Error(payload?.msg || 'FinMind 回應失敗');
      }
      return payload.data;
    } catch (error) {
      lastError = error instanceof Error && error.name === 'AbortError'
        ? new Error(`請求逾時（${options.timeoutMs}ms）`)
        : error;
      if (attempt < options.retries) {
        await new Promise(resolve => setTimeout(resolve, 100 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timeout);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('同步失敗');
}

async function fetchSymbolPrices(
  symbol: string,
  startDate: Date,
  options: { timeoutMs: number; retries: number; endDate?: Date },
): Promise<StockPriceQuote[]> {
  const url = `${API_BASE}?dataset=TaiwanStockPrice&data_id=${encodeURIComponent(symbol)}&start_date=${toApiDate(startDate)}${options.endDate ? `&end_date=${toApiDate(options.endDate)}` : ''}`;
  const rows = await fetchFinMindRows(url, options);
  return rows
    .map((row: any) => ({
      symbol: String(row.stock_id || symbol),
      date: String(row.date || '').replace(/-/g, ''),
      close: Number(row.close),
    }))
    .filter((quote: StockPriceQuote) => (
      /^\d{8}$/.test(quote.date) && Number.isFinite(quote.close) && quote.close > 0
    ));
}

function normalizeApiDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/-/g, '').trim();
  return /^\d{8}$/.test(digits) ? digits : null;
}

async function fetchSymbolCashDividends(
  symbol: string,
  startDate: Date,
  today: Date,
  options: { timeoutMs: number; retries: number },
): Promise<Array<{ date: string; cashPerShare: number }>> {
  const url = `${API_BASE}?dataset=TaiwanStockDividend&data_id=${encodeURIComponent(symbol)}&start_date=${toApiDate(startDate)}&end_date=${toApiDate(today)}`;
  const rows = await fetchFinMindRows(url, options);
  const cashByExDate = new Map<string, number>();

  rows.forEach((row: any) => {
    const date = normalizeApiDate(row.CashExDividendTradingDate);
    if (!date) return;
    const cash = Number(row.CashEarningsDistribution || 0) + Number(row.CashStatutorySurplus || 0);
    if (!Number.isFinite(cash) || cash <= 0) return;
    cashByExDate.set(date, (cashByExDate.get(date) || 0) + cash);
  });

  return Array.from(cashByExDate.entries())
    .map(([date, cashPerShare]) => ({ date, cashPerShare }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

/**
 * Convert cash dividend rows into price-adjustment factors. Stock dividends
 * are not adjusted here because they already add shares through zero-cost lots;
 * only the cash portion should move historical closes.
 */
function buildDividendAdjustments(
  cashDividends: Array<{ date: string; cashPerShare: number }>,
  rawPrices: Record<string, number>,
): StockDividendAdjustment[] {
  const dates = Object.keys(rawPrices).filter(date => /^\d{8}$/.test(date)).sort();
  const firstPriceDate = dates[0];

  return cashDividends.flatMap(dividend => {
    if (!/^\d{8}$/.test(dividend.date) || !(dividend.cashPerShare > 0)) return [];
    let previousDate: string | undefined;
    for (let index = dates.length - 1; index >= 0; index -= 1) {
      if (dates[index] < dividend.date) {
        previousDate = dates[index];
        break;
      }
    }
    // No quote exists before this ex-date, so no held position could cross it.
    if (!previousDate) {
      if (!firstPriceDate || dividend.date <= firstPriceDate) return [];
      throw new Error(`缺少 ${dividend.date} 除息前收盤價`);
    }
    const previousClose = rawPrices[previousDate];
    const factor = (previousClose - dividend.cashPerShare) / previousClose;
    if (!Number.isFinite(factor) || factor <= 0 || factor > 1) {
      throw new Error(`${dividend.date} 除息金額高於前收盤價`);
    }
    return [{
      date: dividend.date,
      cashPerShare: dividend.cashPerShare,
      factor: Math.round(factor * 1e8) / 1e8,
    }];
  });
}

/** Get the latest quote, or the quote `pointsAgo` trading observations earlier. */
export function getTradingPointQuote(
  cache: StockPriceCache,
  symbol: string,
  pointsAgo: number,
  today = new Date(),
): StockPriceQuote | undefined {
  const maxDate = toCacheDate(today);
  const dates = datesOnOrBefore(cache, symbol, maxDate);
  const date = dates[dates.length - 1 - Math.max(0, pointsAgo)];
  if (!date) return undefined;

  return { symbol, date, close: cache.prices[symbol][date] };
}

/** Get the last close on or before the prior year end, for year-to-date return. */
export function getYearStartQuote(
  cache: StockPriceCache,
  symbol: string,
  today = new Date(),
): StockPriceQuote | undefined {
  const year = today.getFullYear();
  const maxDate = `${year - 1}1231`;
  const dates = datesOnOrBefore(cache, symbol, maxDate);
  const date = dates[dates.length - 1];
  if (!date) return undefined;

  return { symbol, date, close: cache.prices[symbol][date] };
}

/** Get the first available trading close in the current calendar year. */
export function getFirstTradingYearQuote(
  cache: StockPriceCache,
  symbol: string,
  today = new Date(),
): StockPriceQuote | undefined {
  const year = today.getFullYear();
  const minDate = `${year}0101`;
  const maxDate = toCacheDate(today);
  const dates = getDateIndex(cache, symbol)
    .filter(date => date >= minDate && date <= maxDate);
  const date = dates[0];
  if (!date) return undefined;

  return { symbol, date, close: cache.prices[symbol][date] };
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function ymdToDate(ymd: string): Date {
  return new Date(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8)),
  );
}

/** Normalize `YYYYMMDD` / `YYYY-MM-DD` / Date into a cache date. */
function toRequestedYmd(value: Date | string | undefined): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return toCacheDate(value);
  const digits = value.replace(/-/g, '');
  return /^\d{8}$/.test(digits) ? digits : undefined;
}

/**
 * Fetch a long range in bounded windows so the API never has to return a
 * decade of rows in one response.
 */
async function fetchSymbolHistory(
  symbol: string,
  startDate: Date,
  today: Date,
  options: { timeoutMs: number; retries: number; chunkDays?: number },
): Promise<StockPriceQuote[]> {
  const chunkDays = Math.max(30, options.chunkDays || 365);
  const last = startOfLocalDay(today);
  const quotes: StockPriceQuote[] = [];
  let cursor = startOfLocalDay(startDate);

  while (cursor.getTime() <= last.getTime()) {
    const chunkEnd = new Date(cursor);
    chunkEnd.setDate(chunkEnd.getDate() + chunkDays - 1);
    const end = chunkEnd.getTime() > last.getTime() ? last : chunkEnd;
    quotes.push(...await fetchSymbolPrices(symbol, cursor, { ...options, endDate: end }));
    const next = new Date(end);
    next.setDate(next.getDate() + 1);
    cursor = next;
  }

  return quotes;
}

export async function syncStockPrices(
  symbols: string[],
  options: {
    days?: number;
    today?: Date;
    force?: boolean;
    concurrency?: number;
    timeoutMs?: number;
    retries?: number;
    /** Earliest trade date; history is backfilled from here in chunks. */
    earliestDate?: Date | string;
    /** Days per API request when backfilling. */
    chunkDays?: number;
  } = {},
): Promise<StockPriceSyncResult> {
  const today = options.today || new Date();
  const earliestYmd = toRequestedYmd(options.earliestDate);
  const uniqueSymbols = Array.from(new Set(symbols.filter(Boolean)));
  let cache = await loadStockPriceCache();
  const pendingSymbols = getSymbolsNeedingSync(
    cache,
    uniqueSymbols,
    today,
    options.force,
    earliestYmd,
  );

  if (pendingSymbols.length === 0) {
    return {
      cache,
      errors: [],
      updatedSymbols: [],
      failedSymbols: [],
      skippedSymbols: uniqueSymbols,
    };
  }

  const startDate = new Date(today);
  startDate.setDate(startDate.getDate() - (options.days || 400));
  const errors: string[] = [];
  const updatedSymbols: string[] = [];
  const failedSymbols: string[] = [];
  const quotes: StockPriceQuote[] = [];
  const metaUpdates: Record<string, StockPriceMeta> = {};
  const adjustmentUpdates: Record<string, StockDividendAdjustment[]> = {};

  const workerCount = Math.max(1, Math.min(options.concurrency || 4, pendingSymbols.length || 1));
  let cursor = 0;
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < pendingSymbols.length) {
      const symbol = pendingSymbols[cursor];
      cursor += 1;
      const previousMeta = cache.meta?.[symbol];
      const needsBackfill = Boolean(
        earliestYmd && (!previousMeta?.backfillFrom || previousMeta.backfillFrom > earliestYmd),
      );
      const symbolStart = needsBackfill && earliestYmd ? ymdToDate(earliestYmd) : startDate;
      try {
        const fetchOptions = {
          timeoutMs: Math.max(1000, options.timeoutMs || 15000),
          retries: Math.max(0, options.retries ?? 1),
        };
        const symbolQuotes = needsBackfill
          ? await fetchSymbolHistory(symbol, symbolStart, today, {
            ...fetchOptions,
            chunkDays: options.chunkDays,
          })
          : await fetchSymbolPrices(symbol, symbolStart, fetchOptions);
        quotes.push(...symbolQuotes);
        if (symbolQuotes.length > 0) updatedSymbols.push(symbol);
        const fetchedDates = symbolQuotes.map(quote => quote.date).sort();
        const cachedDates = Object.keys(cache.prices[symbol] || {}).sort();

        const requestedYmd = earliestYmd || toCacheDate(startDate);
        const adjustmentStartYmd = previousMeta?.adjustmentFrom
          && previousMeta.adjustmentFrom < requestedYmd
          ? previousMeta.adjustmentFrom
          : requestedYmd;
        let adjustmentSynced = false;
        let adjustmentError: string | undefined;
        try {
          const cashDividends = await fetchSymbolCashDividends(
            symbol,
            ymdToDate(adjustmentStartYmd),
            today,
            fetchOptions,
          );
          const rawPrices: Record<string, number> = { ...(cache.prices[symbol] || {}) };
          symbolQuotes.forEach(quote => {
            rawPrices[quote.date] = quote.close;
          });
          adjustmentUpdates[symbol] = buildDividendAdjustments(cashDividends, rawPrices);
          adjustmentSynced = true;
        } catch (error: any) {
          adjustmentError = error?.message || '除權息資料同步失敗';
          errors.push(`${symbol} 除權息：${adjustmentError}`);
        }

        metaUpdates[symbol] = {
          lastAttemptAt: today.toISOString(),
          lastSuccessAt: today.toISOString(),
          lastQuoteDate: fetchedDates[fetchedDates.length - 1]
            || previousMeta?.lastQuoteDate
            || cachedDates[cachedDates.length - 1],
          lastError: undefined,
          failureCount: 0,
          backfillFrom: needsBackfill ? earliestYmd : previousMeta?.backfillFrom,
          adjustmentFrom: adjustmentSynced ? adjustmentStartYmd : previousMeta?.adjustmentFrom,
          adjustmentLastAttemptAt: today.toISOString(),
          adjustmentLastSuccessAt: adjustmentSynced
            ? today.toISOString()
            : previousMeta?.adjustmentLastSuccessAt,
          adjustmentError,
        };
      } catch (error: any) {
        const message = error?.message || '同步失敗';
        const cachedDates = Object.keys(cache.prices[symbol] || {}).sort();
        errors.push(`${symbol}: ${message}`);
        failedSymbols.push(symbol);
        metaUpdates[symbol] = {
          lastAttemptAt: today.toISOString(),
          lastSuccessAt: previousMeta?.lastSuccessAt,
          lastQuoteDate: previousMeta?.lastQuoteDate || cachedDates[cachedDates.length - 1],
          lastError: message,
          failureCount: (previousMeta?.failureCount ?? 0) + 1,
          backfillFrom: previousMeta?.backfillFrom,
          adjustmentFrom: previousMeta?.adjustmentFrom,
          adjustmentLastAttemptAt: previousMeta?.adjustmentLastAttemptAt,
          adjustmentLastSuccessAt: previousMeta?.adjustmentLastSuccessAt,
          adjustmentError: previousMeta?.adjustmentError,
        };
      }
    }
  });
  await Promise.all(workers);

  cache = mergeStockPriceCache(cache, quotes, today, metaUpdates, adjustmentUpdates);
  try {
    await saveStockPriceCache(cache);
  } catch (error: any) {
    errors.push(`快取寫入失敗: ${error?.message || '未知錯誤'}`);
  }

  return {
    cache,
    errors,
    updatedSymbols,
    failedSymbols,
    skippedSymbols: uniqueSymbols.filter(symbol => !pendingSymbols.includes(symbol)),
  };
}
