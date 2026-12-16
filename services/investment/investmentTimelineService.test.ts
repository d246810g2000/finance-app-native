import { computeInvestmentAssetTimeline } from './investmentTimelineService';
import { StockTrade } from './stockTradeService';
import { StockPriceCache } from './stockPriceService';

function makeTrade(partial: Partial<StockTrade> & Pick<StockTrade, 'id' | 'date' | 'side' | 'name'>): StockTrade {
  return {
    sourceId: partial.id,
    shares: 100,
    amount: 10000,
    sourceAmount: 10000,
    account: '股票',
    ownership: 'personal',
    lineNumber: 1,
    note: '',
    ...partial,
  };
}

describe('investmentTimelineService', () => {
  it('builds a non-negative asset timeline from share balances and historical prices', () => {
    const trades = [
      makeTrade({
        id: 'buy',
        date: '20260115',
        side: 'buy',
        name: '鴻海',
        symbol: '2317',
        purchasePrice: 100,
        shares: 10,
      }),
      makeTrade({
        id: 'sell',
        date: '20260210',
        side: 'sell',
        name: '鴻海',
        symbol: '2317',
        costPrice: 100,
        salePrice: 110,
        shares: 10,
      }),
    ];

    expect(computeInvestmentAssetTimeline(trades, {
      '2317': { symbol: '2317', date: '20260220', close: 120 },
    })).toEqual([
      { month: '2026-01', value: 1000, source: 'estimate' },
      { month: '2026-02', value: 0, source: 'close' },
    ]);
  });

  it('clamps missing opening inventory to zero instead of producing negative assets', () => {
    const trades = [
      makeTrade({
        id: 'sell-without-lot',
        date: '20260110',
        side: 'sell',
        name: '鴻海',
        symbol: '2317',
        costPrice: 100,
        salePrice: 110,
        shares: 5,
      }),
      makeTrade({
        id: 'buy',
        date: '20260210',
        side: 'buy',
        name: '鴻海',
        symbol: '2317',
        purchasePrice: 100,
        shares: 5,
      }),
    ];

    expect(computeInvestmentAssetTimeline(trades, {
      '2317': { symbol: '2317', date: '20260220', close: 120 },
    })).toEqual([
      { month: '2026-01', value: 0, source: 'close' },
      { month: '2026-02', value: 600, source: 'close' },
    ]);
  });

  it('extends the timeline through the requested current month when there are no new trades', () => {
    const trades = [makeTrade({
      id: 'buy',
      date: '20260515',
      side: 'buy',
      name: '鴻海',
      symbol: '2317',
      purchasePrice: 100,
      shares: 10,
    })];

    const timeline = computeInvestmentAssetTimeline(
      trades,
      { '2317': { symbol: '2317', date: '20260825', close: 120 } },
      new Date(2026, 7, 26),
    );

    expect(timeline).toEqual([
      { month: '2026-05', value: 1000, source: 'estimate' },
      { month: '2026-06', value: 1000, source: 'estimate' },
      { month: '2026-07', value: 1000, source: 'estimate' },
      { month: '2026-08', value: 1200, source: 'close' },
    ]);
  });

  it('values each month at that month-end close instead of the latest price', () => {
    const trades = [
      makeTrade({
        id: 'jan',
        date: '20260115',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 500,
        shares: 10,
      }),
      makeTrade({
        id: 'feb',
        date: '20260215',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 600,
        shares: 10,
      }),
    ];
    const cache: StockPriceCache = {
      version: 3,
      syncedAt: null,
      prices: {
        '2330': {
          '20260130': 550,
          '20260227': 650,
          '20260331': 700,
        },
      },
    };

    expect(computeInvestmentAssetTimeline(
      trades,
      {},
      new Date(2026, 2, 31),
      cache,
    )).toEqual([
      { month: '2026-01', value: 5500, source: 'close' },
      { month: '2026-02', value: 13000, source: 'close' },
      { month: '2026-03', value: 14000, source: 'close' },
    ]);
  });

  it('excludes trades after throughDate and clamps the final month quote', () => {
    const trades = [
      makeTrade({
        id: 'jan',
        date: '20260110',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 500,
        shares: 10,
      }),
      makeTrade({
        id: 'mar',
        date: '20260310',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 900,
        shares: 10,
      }),
    ];
    const cache: StockPriceCache = {
      version: 3,
      syncedAt: null,
      prices: {
        '2330': {
          '20260130': 550,
          '20260213': 600,
          '20260227': 650,
          '20260331': 700,
        },
      },
    };

    expect(computeInvestmentAssetTimeline(
      trades,
      {},
      new Date(2026, 1, 15),
      cache,
    )).toEqual([
      { month: '2026-01', value: 5500, source: 'close' },
      { month: '2026-02', value: 6000, source: 'close' },
    ]);
  });

  it('restores cash dividends so month-end holdings do not show a fake ex-dividend drop', () => {
    const trades = [
      makeTrade({
        id: 'buy',
        date: '20251220',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 100,
        shares: 10,
      }),
    ];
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

    expect(computeInvestmentAssetTimeline(
      trades,
      {},
      new Date(2026, 0, 31),
      cache,
    )).toEqual([
      { month: '2025-12', value: 950, source: 'close' },
      { month: '2026-01', value: 950, source: 'close' },
    ]);
  });

  it('marks months that use trade-price estimates or have no price at all', () => {
    const trades = [
      makeTrade({
        id: 'jan',
        date: '20260105',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 500,
        shares: 10,
      }),
      makeTrade({
        id: 'feb',
        date: '20260205',
        side: 'buy',
        name: '鴻海',
        symbol: '2317',
        shares: 10,
      }),
    ];
    const cache: StockPriceCache = {
      version: 3,
      syncedAt: null,
      prices: { '2330': { '20260130': 550 } },
    };

    const timeline = computeInvestmentAssetTimeline(
      trades,
      {},
      new Date(2026, 1, 28),
      cache,
    );

    expect(timeline).toEqual([
      { month: '2026-01', value: 5500, source: 'close' },
      // 2317 has no quote and no unit price, so it contributes zero.
      { month: '2026-02', value: 5500, source: 'missing' },
    ]);
  });
});
