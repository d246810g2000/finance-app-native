import type { CurrentHolding, PositionMover, StockPosition } from '../../services/investment/portfolioService';
import type { StockTrade } from '../../services/investment/stockTradeService';
import {
  createEmptyStockPriceCache,
  mergeStockPriceCache,
  StockPriceCache,
} from '../../services/investment/stockPriceService';
import {
  buildInvestmentPerformanceViewModel,
  sortInvestmentPositions,
} from './investmentPerformanceViewModel';

// syncStockPrices refreshes the on-disk cache; keep its optional network call offline.
global.fetch = jest.fn().mockResolvedValue({
  ok: true,
  json: async () => ({ status: 200, msg: 'success', data: [] }),
}) as unknown as typeof fetch;

function makeHolding(partial: Partial<CurrentHolding> & Pick<CurrentHolding, 'id' | 'name'>): CurrentHolding {
  return {
    shares: 1000,
    totalCost: 100000,
    averageCost: 100,
    displayValue: 100000,
    ...partial,
  };
}

function makePosition(partial: Partial<StockPosition> & Pick<StockPosition, 'id' | 'name'>): StockPosition {
  return {
    account: '股票',
    ownership: 'personal',
    shares: 1000,
    averageCost: 100,
    totalCost: 100000,
    ...partial,
  };
}

function makeTrade(id: string, date: string): StockTrade {
  return {
    id,
    sourceId: id,
    date,
    side: 'buy',
    name: '台積電',
    symbol: '2330',
    shares: 100,
    purchasePrice: 100,
    amount: 10000,
    sourceAmount: 10000,
    account: '股票',
    ownership: 'personal',
    lineNumber: 1,
    note: '台積電 100 100股',
  };
}

describe('investment performance view model', () => {
  it('returns an empty summary when there are no holdings', () => {
    const result = buildInvestmentPerformanceViewModel({
      holdings: [],
      priceCache: createEmptyStockPriceCache(),
      period: '1d',
    });

    expect(result.periodLabel).toBe('近1日');
    expect(result.rows).toEqual([]);
    expect(result.topRows).toEqual([]);
    expect(result.summary).toMatchObject({
      currentMarketValue: 0,
      baselineMarketValue: 0,
      marketValueChange: 0,
      changePercent: 0,
      availableCount: 0,
      unavailableCount: 0,
    });
  });

  it('compares current holdings with the selected trading point', () => {
    const priceCache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260817', close: 99 },
      { symbol: '2330', date: '20260818', close: 100 },
      { symbol: '2330', date: '20260819', close: 101 },
      { symbol: '2330', date: '20260820', close: 102 },
      { symbol: '2330', date: '20260821', close: 104 },
      { symbol: '2330', date: '20260824', close: 110 },
    ], new Date(2026, 7, 24));

    const oneDay = buildInvestmentPerformanceViewModel({
      holdings: [makeHolding({ id: '2330', name: '台積電', symbol: '2330' })],
      priceCache,
      period: '1d',
      today: new Date(2026, 7, 25),
    });
    expect(oneDay.rows[0]).toMatchObject({
      baselinePrice: 104,
      baselineDate: '20260821',
      currentPrice: 110,
      currentDate: '20260824',
      changePercent: 5.77,
      marketValueChange: 6000,
      currentMarketValue: 110000,
    });

    const fiveDays = buildInvestmentPerformanceViewModel({
      holdings: [makeHolding({ id: '2330', name: '台積電', symbol: '2330' })],
      priceCache,
      period: '5d',
      today: new Date(2026, 7, 25),
    });
    expect(fiveDays.rows[0]).toMatchObject({
      baselinePrice: 100,
      baselineDate: '20260818',
      changePercent: 10,
      marketValueChange: 10000,
    });
  });

  it('uses the prior year-end close for year-to-date performance', () => {
    const priceCache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20251231', close: 90 },
      { symbol: '2330', date: '20260104', close: 95 },
      { symbol: '2330', date: '20260824', close: 99 },
    ], new Date(2026, 7, 24));

    const result = buildInvestmentPerformanceViewModel({
      holdings: [makeHolding({ id: '2330', name: '台積電', symbol: '2330' })],
      priceCache,
      period: 'ytd',
      today: new Date(2026, 7, 25),
    });

    expect(result.rows[0]).toMatchObject({
      baselinePrice: 90,
      baselineDate: '20251231',
      currentPrice: 99,
      changePercent: 10,
      marketValueChange: 9000,
    });
  });

  it('uses dividend-restored baseline prices for year-to-date performance', () => {
    const priceCache: StockPriceCache = {
      version: 4,
      syncedAt: null,
      prices: {
        '2330': {
          '20251231': 100,
          '20260115': 95,
          '20260824': 95,
        },
      },
      adjustments: {
        '2330': [{ date: '20260115', cashPerShare: 5, factor: 0.95 }],
      },
      meta: {},
    };

    const result = buildInvestmentPerformanceViewModel({
      holdings: [makeHolding({ id: '2330', name: '台積電', symbol: '2330' })],
      priceCache,
      period: 'ytd',
      today: new Date(2026, 7, 25),
    });

    expect(result.rows[0]).toMatchObject({
      baselinePrice: 95,
      baselineDate: '20251231',
      currentPrice: 95,
      changePercent: 0,
      marketValueChange: 0,
    });
  });

  it('falls back to the first trading close of the year when the prior year has no quote', () => {
    const priceCache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260104', close: 95 },
      { symbol: '2330', date: '20260824', close: 99 },
    ], new Date(2026, 7, 24));

    const result = buildInvestmentPerformanceViewModel({
      holdings: [makeHolding({ id: '2330', name: '台積電', symbol: '2330' })],
      priceCache,
      period: 'ytd',
      today: new Date(2026, 7, 25),
    });

    expect(result.rows[0]).toMatchObject({
      baselinePrice: 95,
      baselineDate: '20260104',
      changePercent: 4.21,
    });
  });

  it('uses the shares held at the baseline date instead of today’s balance', () => {
    const priceCache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260817', close: 99 },
      { symbol: '2330', date: '20260818', close: 100 },
      { symbol: '2330', date: '20260819', close: 101 },
      { symbol: '2330', date: '20260820', close: 102 },
      { symbol: '2330', date: '20260821', close: 104 },
      { symbol: '2330', date: '20260824', close: 110 },
    ], new Date(2026, 7, 24));
    const trades = [
      makeTrade('old', '20260801'),
      makeTrade('today', '20260824'),
    ];

    const result = buildInvestmentPerformanceViewModel({
      holdings: [makeHolding({ id: '2330', name: '台積電', symbol: '2330', shares: 200 })],
      priceCache,
      period: '5d',
      trades,
      today: new Date(2026, 7, 25),
    });

    // 基準日只持有 100 股；今天加買的 100 股不套用整段漲幅。
    expect(result.rows[0]).toMatchObject({
      baselinePrice: 100,
      baselineShares: 100,
      changePercent: 10,
      marketValueChange: 1000,
      currentMarketValue: 22000,
    });
  });

  it('leaves the period return unavailable when the stock was bought after the baseline', () => {
    const priceCache = mergeStockPriceCache(createEmptyStockPriceCache(), [
      { symbol: '2330', date: '20260817', close: 99 },
      { symbol: '2330', date: '20260818', close: 100 },
      { symbol: '2330', date: '20260819', close: 101 },
      { symbol: '2330', date: '20260820', close: 102 },
      { symbol: '2330', date: '20260821', close: 104 },
      { symbol: '2330', date: '20260824', close: 110 },
    ], new Date(2026, 7, 24));

    const result = buildInvestmentPerformanceViewModel({
      holdings: [makeHolding({ id: '2330', name: '台積電', symbol: '2330' })],
      priceCache,
      period: '5d',
      trades: [makeTrade('today', '20260824')],
      today: new Date(2026, 7, 25),
    });

    expect(result.rows[0]).toMatchObject({ baselineShares: 0 });
    expect(result.rows[0].changePercent).toBeUndefined();
    expect(result.summary.availableCount).toBe(0);
  });

  it('keeps unavailable rows but excludes them from the period summary', () => {
    const priceCache: StockPriceCache = {
      version: 2,
      syncedAt: null,
      prices: {
        '2330': {
          '20260817': 96,
          '20260818': 97,
          '20260819': 98,
          '20260820': 99,
          '20260821': 100,
          '20260824': 100,
        },
      },
    };
    const result = buildInvestmentPerformanceViewModel({
      holdings: [
        makeHolding({ id: '2330', name: '台積電', symbol: '2330' }),
        makeHolding({ id: 'missing', name: '缺價股', symbol: '9999' }),
      ],
      priceCache,
      period: '5d',
      today: new Date(2026, 7, 25),
    });

    expect(result.summary.availableCount).toBe(1);
    expect(result.summary.unavailableCount).toBe(1);
    expect(result.summary.currentMarketValue).toBe(100000);
    expect(result.summary.baselineMarketValue).toBe(97000);
    expect(result.rows.map(row => row.id)).toEqual(['2330', 'missing']);
    expect(result.rows[1].changePercent).toBeUndefined();
  });

  it('ranks rows by absolute percentage change and limits visible rows', () => {
    const priceCache: StockPriceCache = {
      version: 2,
      syncedAt: null,
      prices: {
        A: { '20260824': 110 },
        B: { '20260824': 80 },
        C: { '20260824': 101 },
      },
    };
    const result = buildInvestmentPerformanceViewModel({
      holdings: [
        makeHolding({ id: 'A', name: '大漲', symbol: 'A' }),
        makeHolding({ id: 'B', name: '大跌', symbol: 'B' }),
        makeHolding({ id: 'C', name: '小漲', symbol: 'C' }),
      ],
      priceCache,
      period: '1d',
      today: new Date(2026, 7, 25),
    });

    expect(result.rows.map(row => row.id)).toEqual(['A', 'B', 'C']);
    expect(result.topRows.map(row => row.id)).toEqual(['A', 'B', 'C']);
  });
});

describe('investment holding sorting', () => {
  const movers = new Map<string, PositionMover>([
    ['2330', {
      id: '2330',
      name: '台積電',
      symbol: '2330',
      shares: 1000,
      previousClose: 100,
      currentClose: 110,
      change: 10000,
      changePercent: 10,
    }],
    ['2317', {
      id: '2317',
      name: '鴻海',
      symbol: '2317',
      shares: 1000,
      previousClose: 100,
      currentClose: 90,
      change: -10000,
      changePercent: -10,
    }],
  ]);
  const positions = [
    makePosition({ id: '2330', name: '台積電', symbol: '2330', unrealizedPnl: 1000, unrealizedPnlPercent: 1, marketValue: 101000 }),
    makePosition({ id: '2317', name: '鴻海', symbol: '2317', unrealizedPnl: -2000, unrealizedPnlPercent: -2, marketValue: 98000 }),
    makePosition({ id: 'missing', name: '缺價股' }),
  ];

  it('sorts by total P&L and places missing values last', () => {
    expect(sortInvestmentPositions(positions, movers, 'pnl', 'desc').map(item => item.id))
      .toEqual(['2330', '2317', 'missing']);
    expect(sortInvestmentPositions(positions, movers, 'pnl', 'asc').map(item => item.id))
      .toEqual(['2317', '2330', 'missing']);
  });

  it('sorts by absolute day impact regardless of direction', () => {
    expect(sortInvestmentPositions(positions, movers, 'day', 'desc').map(item => item.id))
      .toEqual(['2330', '2317', 'missing']);
    expect(sortInvestmentPositions(positions, movers, 'day', 'asc').map(item => item.id))
      .toEqual(['2317', '2330', 'missing']);
  });

  it('sorts by market value and return', () => {
    expect(sortInvestmentPositions(positions, movers, 'market', 'desc').map(item => item.id))
      .toEqual(['2330', '2317', 'missing']);
    expect(sortInvestmentPositions(positions, movers, 'return', 'asc').map(item => item.id))
      .toEqual(['2317', '2330', 'missing']);
  });
});
