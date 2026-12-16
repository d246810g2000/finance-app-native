import * as FileSystem from 'expo-file-system/legacy';
import {
  createEmptyStockPriceCache,
  getAdjustedQuoteOnOrBefore,
  getFirstTradingYearQuote,
  getDividendAdjustmentFactor,
  getQuoteFreshness,
  getSymbolsNeedingSync,
  getTradingPointQuote,
  getYearStartQuote,
  getLatestQuotes,
  getPreviousQuotes,
  getQuoteOnOrBefore,
  loadStockPriceCache,
  mergeStockPriceCache,
  summarizeQuoteFreshness,
  syncStockPrices,
  type StockPriceCache,
} from './stockPriceService';

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: '/document/',
  cacheDirectory: '/cache/',
  EncodingType: { UTF8: 'utf8' },
  getInfoAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
}));

const mockedGetInfo = FileSystem.getInfoAsync as jest.Mock;
const mockedRead = FileSystem.readAsStringAsync as jest.Mock;
const mockedWrite = FileSystem.writeAsStringAsync as jest.Mock;

describe('stock price cache', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('merges quotes without losing existing dates', () => {
    const merged = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260810', close: 1000 },
    ], new Date(2026, 7, 20));

    const mergedAgain = mergeStockPriceCache(merged, [
      { symbol: '2330', date: '20260811', close: 1010 },
    ], new Date(2026, 7, 21));

    expect(mergedAgain.prices['2330']).toEqual({
      '20260810': 1000,
      '20260811': 1010,
    });
  });

  it('returns the latest quote on or before today', () => {
    const cache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260810', close: 1000 },
      { symbol: '2330', date: '20260820', close: 1010 },
      { symbol: '2330', date: '20260830', close: 1020 },
    ]);

    const quotes = getLatestQuotes(cache, ['2330'], new Date(2026, 7, 21));
    expect(quotes['2330']).toEqual({ symbol: '2330', date: '20260820', close: 1010 });
  });

  it('returns the previous trading quote', () => {
    const cache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260818', close: 990 },
      { symbol: '2330', date: '20260819', close: 1000 },
      { symbol: '2330', date: '20260820', close: 1010 },
    ]);

    const quotes = getPreviousQuotes(cache, ['2330'], new Date(2026, 7, 20));
    expect(quotes['2330']).toEqual({ symbol: '2330', date: '20260819', close: 1000 });
  });

  it('returns a selected earlier trading quote for period returns', () => {
    const cache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260817', close: 980 },
      { symbol: '2330', date: '20260818', close: 990 },
      { symbol: '2330', date: '20260819', close: 1000 },
      { symbol: '2330', date: '20260820', close: 1010 },
    ]);

    expect(getTradingPointQuote(cache, '2330', 0, new Date(2026, 7, 20)))
      .toEqual({ symbol: '2330', date: '20260820', close: 1010 });
    expect(getTradingPointQuote(cache, '2330', 1, new Date(2026, 7, 20)))
      .toEqual({ symbol: '2330', date: '20260819', close: 1000 });
    expect(getTradingPointQuote(cache, '2330', 3, new Date(2026, 7, 20)))
      .toEqual({ symbol: '2330', date: '20260817', close: 980 });
    expect(getTradingPointQuote(cache, '2330', 4, new Date(2026, 7, 20))).toBeUndefined();
  });

  it('returns the prior-year-end quote for year-to-date returns', () => {
    const cache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20251230', close: 970 },
      { symbol: '2330', date: '20251231', close: 980 },
      { symbol: '2330', date: '20260105', close: 1000 },
    ]);

    expect(getYearStartQuote(cache, '2330', new Date(2026, 7, 20)))
      .toEqual({ symbol: '2330', date: '20251231', close: 980 });
    expect(getYearStartQuote(cache, '2330', new Date(2025, 7, 20))).toBeUndefined();
  });

  it('returns the first trading quote of the current year', () => {
    const cache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20251231', close: 980 },
      { symbol: '2330', date: '20260102', close: 995 },
      { symbol: '2330', date: '20260105', close: 1000 },
    ]);

    expect(getFirstTradingYearQuote(cache, '2330', new Date(2026, 7, 20)))
      .toEqual({ symbol: '2330', date: '20260102', close: 995 });
  });

  it('marks legacy price caches for a one-time history refresh', async () => {
    const legacyCache: StockPriceCache = {
      version: 1,
      syncedAt: new Date(2026, 7, 20).toISOString(),
      prices: { '2330': { '20260820': 1010 } },
    };
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue(JSON.stringify(legacyCache));
    mockedWrite.mockResolvedValue(undefined);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 200,
        msg: 'success',
        data: [{ stock_id: '2330', date: '2026-08-19', close: 1000 }],
      }),
    }) as any;

    const result = await syncStockPrices(['2330'], { today: new Date(2026, 7, 21) });

    expect(result.updatedSymbols).toEqual(['2330']);
    expect(result.cache.version).toBe(4);
    expect(result.cache.prices['2330']['20260819']).toBe(1000);
    expect(mockedWrite).toHaveBeenCalledTimes(1);
  });

  it('adjusts historical quotes to a later total-return basis without changing raw prices', () => {
    const cache: StockPriceCache = {
      version: 4,
      syncedAt: null,
      prices: {
        '2330': {
          '20251231': 100,
          '20260115': 95,
          '20260131': 95,
        },
      },
      adjustments: {
        '2330': [{ date: '20260115', cashPerShare: 5, factor: 0.95 }],
      },
      meta: {},
    };

    expect(cache.prices['2330']['20251231']).toBe(100);
    expect(getAdjustedQuoteOnOrBefore(cache, '2330', '20260101', '20260131')?.close)
      .toBeCloseTo(95);
    expect(getAdjustedQuoteOnOrBefore(cache, '2330', '20260131', '20260131'))
      .toEqual({ symbol: '2330', date: '20260131', close: 95 });
    expect(getDividendAdjustmentFactor(cache, '2330', '20251231', '20260114')).toBe(1);
    expect(getDividendAdjustmentFactor(cache, '2330', '20251231', '20260115')).toBeCloseTo(0.95);
    // Legacy caches without adjustments keep raw closes.
    expect(getAdjustedQuoteOnOrBefore({
      version: 3,
      syncedAt: null,
      prices: cache.prices,
    }, '2330', '20260101', '20260131')).toEqual({
      symbol: '2330',
      date: '20251231',
      close: 100,
    });
  });

  it('fetches cash dividend ex-dates and stores adjustment factors', async () => {
    mockedGetInfo.mockResolvedValue({ exists: false });
    mockedWrite.mockResolvedValue(undefined);
    const fetchMock = jest.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => (
        url.includes('dataset=TaiwanStockDividend&')
          ? {
            status: 200,
            msg: 'success',
            data: [{
              stock_id: '2330',
              CashExDividendTradingDate: '2026-01-15',
              CashEarningsDistribution: 5,
              CashStatutorySurplus: 0,
            }],
          }
          : {
            status: 200,
            msg: 'success',
            data: [
              { stock_id: '2330', date: '2026-01-14', close: 100 },
              { stock_id: '2330', date: '2026-01-15', close: 95 },
            ],
          }
      ),
    }));
    global.fetch = fetchMock as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 0, 16),
      earliestDate: '20260114',
      force: true,
    });

    expect(fetchMock.mock.calls.some(call => String(call[0]).includes('dataset=TaiwanStockDividend&')))
      .toBe(true);
    expect(result.cache.adjustments?.['2330']).toEqual([
      { date: '20260115', cashPerShare: 5, factor: 0.95 },
    ]);
    expect(result.cache.meta?.['2330']).toMatchObject({ adjustmentFrom: '20260114' });
  });

  it('falls back to raw closes and retries when dividend history fails', async () => {
    mockedGetInfo.mockResolvedValue({ exists: false });
    mockedWrite.mockResolvedValue(undefined);
    const fetchMock = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes('dataset=TaiwanStockDividend&')) throw new Error('dividend offline');
      return {
        ok: true,
        json: async () => ({
          status: 200,
          msg: 'success',
          data: [
            { stock_id: '2330', date: '2026-01-14', close: 100 },
            { stock_id: '2330', date: '2026-01-15', close: 95 },
          ],
        }),
      };
    });
    global.fetch = fetchMock as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 0, 16),
      earliestDate: '20260114',
      force: true,
      retries: 0,
    });

    expect(result.cache.prices['2330']['20260115']).toBe(95);
    expect(result.cache.meta?.['2330']?.adjustmentError).toContain('dividend offline');
    expect(result.errors).toContain('2330 除權息：dividend offline');
    expect(getAdjustedQuoteOnOrBefore(result.cache, '2330', '20260114', '20260115')?.close)
      .toBeCloseTo(100);
    expect(getSymbolsNeedingSync(
      result.cache,
      ['2330'],
      new Date(2026, 0, 16, 18),
      false,
      '20260114',
    )).toEqual(['2330']);
  });

  it('falls back to an empty cache when stored data is invalid', async () => {
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue('{not-json');

    await expect(loadStockPriceCache()).resolves.toEqual(createEmptyStockPriceCache());
  });

  it('fetches FinMind closes and writes them to the cache', async () => {
    mockedGetInfo.mockResolvedValue({ exists: false });
    mockedWrite.mockResolvedValue(undefined);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 200,
        msg: 'success',
        data: [
          { stock_id: '2330', date: '2026-08-20', close: 1010 },
          { stock_id: '2330', date: 'invalid', close: 999 },
        ],
      }),
    }) as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 21),
      force: true,
    });

    expect(result.errors).toEqual([]);
    expect(result.updatedSymbols).toEqual(['2330']);
    expect(result.cache.prices['2330']['20260820']).toBe(1010);
    expect(mockedWrite).toHaveBeenCalledTimes(1);
  });

  it('keeps existing cached prices when FinMind fails', async () => {
    const existing = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260819', close: 1000 },
    ], new Date(2026, 7, 19));
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue(JSON.stringify(existing));
    mockedWrite.mockResolvedValue(undefined);
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 20),
      force: true,
    });

    expect(result.errors).toEqual(['2330: offline']);
    expect(result.cache.prices['2330']['20260819']).toBe(1000);
  });

  it('does not refetch symbols that already succeeded today', async () => {
    const syncedAt = new Date(2026, 7, 20, 9);
    const cache = mergeStockPriceCache(
      createEmptyStockPriceCache(),
      [{ symbol: '2330', date: '20260820', close: 1010 }],
      syncedAt,
      {
        '2330': {
          lastAttemptAt: syncedAt.toISOString(),
          lastSuccessAt: syncedAt.toISOString(),
          lastQuoteDate: '20260820',
          failureCount: 0,
        },
      },
    );
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue(JSON.stringify(cache));
    global.fetch = jest.fn() as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 20, 18),
    });

    expect(global.fetch).not.toHaveBeenCalled();
    expect(result.skippedSymbols).toEqual(['2330']);
    expect(result.errors).toEqual([]);
  });

  it('retries a symbol that failed earlier the same day', async () => {
    const failedAt = new Date(2026, 7, 20, 9);
    const cache = mergeStockPriceCache(
      createEmptyStockPriceCache(),
      [{ symbol: '2330', date: '20260819', close: 1000 }],
      failedAt,
      {
        '2330': {
          lastAttemptAt: failedAt.toISOString(),
          lastQuoteDate: '20260819',
          lastError: 'offline',
          failureCount: 1,
        },
      },
    );
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue(JSON.stringify(cache));
    mockedWrite.mockResolvedValue(undefined);
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 200,
        msg: 'success',
        data: [{ stock_id: '2330', date: '2026-08-20', close: 1010 }],
      }),
    }) as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 20, 18),
    });

    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(result.errors).toEqual([]);
    expect(result.cache.meta?.['2330']).toMatchObject({
      lastQuoteDate: '20260820',
      failureCount: 0,
      lastError: undefined,
    });
  });

  it('records failure metadata without dropping the last good quote', async () => {
    const syncedAt = new Date(2026, 7, 19);
    const existing = mergeStockPriceCache(
      createEmptyStockPriceCache(),
      [{ symbol: '2330', date: '20260819', close: 1000 }],
      syncedAt,
      {
        '2330': {
          lastAttemptAt: syncedAt.toISOString(),
          lastSuccessAt: syncedAt.toISOString(),
          lastQuoteDate: '20260819',
          failureCount: 0,
        },
      },
    );
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue(JSON.stringify(existing));
    mockedWrite.mockResolvedValue(undefined);
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 20),
      force: true,
    });

    expect(result.errors).toEqual(['2330: offline']);
    expect(result.failedSymbols).toEqual(['2330']);
    expect(result.cache.prices['2330']['20260819']).toBe(1000);
    expect(result.cache.meta?.['2330']).toMatchObject({
      lastQuoteDate: '20260819',
      lastError: 'offline',
      failureCount: 1,
    });
  });

  it('returns the last close on or before a requested date', () => {
    const cache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260130', close: 1000 },
      { symbol: '2330', date: '20260227', close: 1100 },
    ], new Date(2026, 1, 28));

    expect(getQuoteOnOrBefore(cache, '2330', '20260131')).toMatchObject({
      date: '20260130',
      close: 1000,
    });
    expect(getQuoteOnOrBefore(cache, '2330', '20260201')?.date).toBe('20260130');
    expect(getQuoteOnOrBefore(cache, '2330', '20261231')).toMatchObject({
      date: '20260227',
      close: 1100,
    });
    expect(getQuoteOnOrBefore(cache, '2317', '20261231')).toBeUndefined();
  });

  it('marks only quotes older than the freshness window as stale', () => {
    const cache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260820', close: 1000 },
      { symbol: '2317', date: '20260701', close: 400 },
    ], new Date(2026, 7, 20), {
      '2330': {
        lastAttemptAt: new Date(2026, 7, 20, 18).toISOString(),
        lastQuoteDate: '20260820',
        failureCount: 0,
      },
      '2317': {
        lastAttemptAt: new Date(2026, 7, 20, 18).toISOString(),
        lastQuoteDate: '20260701',
        lastError: 'offline',
        failureCount: 2,
      },
    });

    expect(getQuoteFreshness(cache, ['2330'], {
      today: new Date(2026, 7, 24),
      staleAfterDays: 10,
    })[0]).toMatchObject({ hasQuote: true, stale: false, daysOld: 4 });

    const summary = summarizeQuoteFreshness(cache, ['2330', '2317', '2303'], {
      today: new Date(2026, 7, 21),
      staleAfterDays: 10,
    });

    expect(summary).toMatchObject({
      total: 3,
      priced: 2,
      missing: 1,
      stale: 1,
      failed: 1,
    });
    expect(summary.staleSymbols).toEqual(['2317']);
    expect(summary.missingSymbols).toEqual(['2303']);
    expect(summary.failedSymbols).toEqual(['2317']);
    expect(summary.failures).toEqual([{ symbol: '2317', message: 'offline' }]);
  });
});

describe('stock price backfill', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetInfo.mockResolvedValue({ exists: false });
    mockedWrite.mockResolvedValue(undefined);
  });

  it('fetches history from the earliest trade date in bounded chunks', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 200, msg: 'success', data: [] }),
    });
    global.fetch = fetchMock as any;

    await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 21),
      earliestDate: '20240115',
      chunkDays: 365,
      force: true,
    });

    const urls = fetchMock.mock.calls.map(call => String(call[0]));
    const priceUrls = urls.filter(url => url.includes('dataset=TaiwanStockPrice&'));
    const dividendUrls = urls.filter(url => url.includes('dataset=TaiwanStockDividend&'));
    expect(priceUrls).toHaveLength(3);
    expect(priceUrls[0]).toContain('start_date=2024-01-15');
    expect(priceUrls[0]).toContain('end_date=2025-01-13');
    expect(priceUrls[1]).toContain('start_date=2025-01-14');
    expect(priceUrls[2]).toContain('end_date=2026-08-21');
    expect(dividendUrls).toHaveLength(1);
    expect(dividendUrls[0]).toContain('start_date=2024-01-15');
    expect(dividendUrls[0]).toContain('end_date=2026-08-21');
  });

  it('records the backfilled from date so later syncs can skip old history', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        status: 200,
        msg: 'success',
        data: [{ stock_id: '2330', date: '2024-01-16', close: 600 }],
      }),
    });
    global.fetch = fetchMock as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 21),
      earliestDate: '20240115',
      force: true,
    });

    expect(result.cache.meta?.['2330']?.backfillFrom).toBe('20240115');
    expect(result.cache.prices['2330']['20240116']).toBe(600);
  });

  it('re-runs a same-day sync when the cache does not cover the earliest trade', async () => {
    const syncedAt = new Date(2026, 7, 21, 9);
    const cache = mergeStockPriceCache(
      createEmptyStockPriceCache(),
      [{ symbol: '2330', date: '20260821', close: 1010 }],
      syncedAt,
      {
        '2330': {
          lastAttemptAt: syncedAt.toISOString(),
          lastSuccessAt: syncedAt.toISOString(),
          lastQuoteDate: '20260821',
          failureCount: 0,
          backfillFrom: '20250101',
        },
      },
    );
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue(JSON.stringify(cache));
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 200, msg: 'success', data: [] }),
    });
    global.fetch = fetchMock as any;

    await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 21, 18),
      earliestDate: '20240115',
    });

    expect(fetchMock).toHaveBeenCalled();
  });

  it('does not re-fetch history that already starts before the earliest trade', async () => {
    const syncedAt = new Date(2026, 7, 21, 9);
    const cache = mergeStockPriceCache(
      createEmptyStockPriceCache(),
      [{ symbol: '2330', date: '20260821', close: 1010 }],
      syncedAt,
      {
        '2330': {
          lastAttemptAt: syncedAt.toISOString(),
          lastSuccessAt: syncedAt.toISOString(),
          lastQuoteDate: '20260821',
          failureCount: 0,
          backfillFrom: '20240101',
          adjustmentFrom: '20240101',
        },
      },
    );
    mockedGetInfo.mockResolvedValue({ exists: true });
    mockedRead.mockResolvedValue(JSON.stringify(cache));
    const fetchMock = jest.fn();
    global.fetch = fetchMock as any;

    const result = await syncStockPrices(['2330'], {
      today: new Date(2026, 7, 21, 18),
      earliestDate: '20240115',
    });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.skippedSymbols).toEqual(['2330']);
  });
});
