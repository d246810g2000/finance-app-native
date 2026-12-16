import { computePortfolioPeriodReturn } from './investmentReturnService';
import type { StockTrade } from './stockTradeService';
import type { StockPriceCache } from './stockPriceService';

function makeTrade(
  partial: Partial<StockTrade> & Pick<StockTrade, 'id' | 'date' | 'side' | 'name'>,
): StockTrade {
  return {
    sourceId: partial.id,
    shares: 10,
    amount: 1000,
    sourceAmount: 1000,
    account: '股票',
    ownership: 'personal',
    lineNumber: 1,
    note: '',
    ...partial,
  };
}

function makeCache(prices: Record<string, Record<string, number>>): StockPriceCache {
  return { version: 3, syncedAt: null, prices, meta: {} };
}

function makeAdjustedCache(
  prices: Record<string, Record<string, number>>,
  adjustments: NonNullable<StockPriceCache['adjustments']>,
): StockPriceCache {
  return { version: 4, syncedAt: null, prices, adjustments, meta: {} };
}

describe('investmentReturnService', () => {
  it('computes a simple Modified Dietz return without flows', () => {
    const result = computePortfolioPeriodReturn({
      trades: [makeTrade({
        id: 'buy',
        date: '20251220',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 100,
        shares: 10,
      })],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 120 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result).toMatchObject({
      startValue: 1000,
      endValue: 1200,
      netFlows: 0,
      weightedFlows: 0,
      gain: 200,
      returnPercent: 20,
      startDate: '20260101',
      endDate: '20260131',
      days: 30,
    });
  });

  it('time-weights a mid-period buy instead of treating it as beginning value', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        makeTrade({
          id: 'opening',
          date: '20251220',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 10,
        }),
        makeTrade({
          id: 'add',
          date: '20260116',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 10,
        }),
      ],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 110 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.startValue).toBe(1000);
    expect(result.endValue).toBe(2200);
    expect(result.netFlows).toBe(1000);
    expect(result.weightedFlows).toBe(500);
    expect(result.gain).toBe(200);
    expect(result.returnPercent).toBe(13.33);
  });

  it('treats sells as withdrawals and dividends as income', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        makeTrade({
          id: 'opening',
          date: '20251220',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 20,
        }),
        makeTrade({
          id: 'sell',
          date: '20260116',
          side: 'sell',
          name: '台積電',
          symbol: '2330',
          costPrice: 100,
          salePrice: 110,
          shares: 10,
          amount: 1100,
          sourceAmount: 1100,
        }),
      ],
      dividends: [{
        id: 'div',
        sourceId: 'div',
        date: '20260120',
        name: '台積電',
        symbol: '2330',
        shares: 10,
        dividendPerShare: 5,
        amount: 50,
        expectedAmount: 50,
        account: '股票',
        ownership: 'personal',
        lineNumber: 1,
        note: '',
        project: '',
      }],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 110 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.startValue).toBe(2000);
    expect(result.endValue).toBe(1100);
    expect(result.sellFlows).toBe(1100);
    expect(result.dividendFlows).toBe(50);
    expect(result.netFlows).toBe(-1150);
    expect(result.gain).toBe(250);
    expect(result.returnPercent).toBe(17.46);
  });

  it('falls back to cost when a boundary has no quote', () => {
    const result = computePortfolioPeriodReturn({
      trades: [makeTrade({
        id: 'buy',
        date: '20251220',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 100,
        shares: 10,
      })],
      priceCache: null,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result).toMatchObject({
      startValue: 1000,
      endValue: 1000,
      gain: 0,
      returnPercent: 0,
      unpricedStartCost: 1000,
      unpricedEndCost: 1000,
    });
  });

  it('treats a mid-period buy fee as part of the contribution', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        makeTrade({
          id: 'opening',
          date: '20251220',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 10,
        }),
        makeTrade({
          id: 'add-with-fee',
          date: '20260116',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 10,
          fee: 20,
        }),
      ],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 110 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.buyFlows).toBe(1020);
    expect(result.netFlows).toBe(1020);
    expect(result.weightedFlows).toBe(510);
    expect(result.gain).toBe(180);
    expect(result.returnPercent).toBe(11.92);
  });

  it('treats a sell fee as a withdrawal, reducing the period gain', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        makeTrade({
          id: 'opening',
          date: '20251220',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 20,
        }),
        makeTrade({
          id: 'sell-with-fee',
          date: '20260116',
          side: 'sell',
          name: '台積電',
          symbol: '2330',
          costPrice: 100,
          salePrice: 110,
          shares: 10,
          amount: 1100,
          sourceAmount: 1000,
          fee: 30,
        }),
      ],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 110 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.sellFlows).toBe(1070);
    expect(result.netFlows).toBe(-1070);
    expect(result.gain).toBe(170);
    expect(result.returnPercent).toBe(11.6);
  });

  it('clamps a future end date to today', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        makeTrade({
          id: 'opening',
          date: '20251220',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 10,
        }),
        makeTrade({
          id: 'add',
          date: '20260116',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 100,
          shares: 10,
        }),
        makeTrade({
          id: 'future',
          date: '20260301',
          side: 'buy',
          name: '台積電',
          symbol: '2330',
          purchasePrice: 200,
          shares: 10,
        }),
      ],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 110 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
      today: new Date(2026, 0, 31),
    });

    expect(result.endDate).toBe('20260131');
    expect(result.netFlows).toBe(1000);
    expect(result.returnPercent).toBe(13.33);
  });
});

describe('investmentReturnService estimates', () => {
  const openingBuy = makeTrade({
    id: 'opening',
    date: '20251220',
    side: 'buy',
    name: '台積電',
    symbol: '2330',
    purchasePrice: 100,
    shares: 10,
  });

  it('values the opening holding at the close before the start date', () => {
    const result = computePortfolioPeriodReturn({
      trades: [openingBuy],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260101': 105, '20260131': 120 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.startValue).toBe(1000);
    expect(result.gain).toBe(200);
  });

  it('marks the return as estimated when a holding has no boundary quote', () => {
    const result = computePortfolioPeriodReturn({
      trades: [openingBuy],
      priceCache: null,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.estimated).toBe(true);
    expect(result.qualityIssueCount).toBe(0);
    expect(result.unpricedEndCount).toBe(1);
    expect(result.estimateReasons).toEqual(['missing_start_price', 'missing_end_price']);
  });

  it('counts FIFO quality issues and marks the return as estimated', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        openingBuy,
        makeTrade({
          id: 'over-sell',
          date: '20260116',
          side: 'sell',
          name: '台積電',
          symbol: '2330',
          costPrice: 100,
          salePrice: 110,
          shares: 20,
          amount: 2200,
          sourceAmount: 2200,
        }),
      ],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 110 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.qualityIssueCount).toBeGreaterThan(0);
    expect(result.estimated).toBe(true);
    expect(result.estimateReasons).toContain('quality_issues');
  });

  it('ignores FIFO issues that predate the period', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        openingBuy,
        makeTrade({
          id: 'old-oversell',
          date: '20251201',
          side: 'sell',
          name: '鴻海',
          symbol: '2317',
          costPrice: 100,
          salePrice: 110,
          shares: 10,
          amount: 1100,
          sourceAmount: 1100,
        }),
      ],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 120 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.qualityIssueCount).toBe(0);
    expect(result.estimated).toBe(false);
    expect(result.estimateReasons).toEqual([]);
  });

  it('uses the reconciled cash proceeds for a sell when available', () => {
    const result = computePortfolioPeriodReturn({
      trades: [
        openingBuy,
        makeTrade({
          id: 'sell-reconciled',
          date: '20260116',
          side: 'sell',
          name: '台積電',
          symbol: '2330',
          costPrice: 100,
          salePrice: 110,
          shares: 10,
          amount: 1100,
          sourceAmount: 1080,
          fee: 30,
          cashProceeds: 1080,
          cashDifference: 0,
        }),
      ],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 110 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.sellFlows).toBe(1080);
  });

  it('does not mark a complete period as estimated', () => {
    const result = computePortfolioPeriodReturn({
      trades: [openingBuy],
      priceCache: makeCache({
        '2330': { '20251231': 100, '20260131': 120 },
      }),
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.estimated).toBe(false);
    expect(result.qualityIssueCount).toBe(0);
    expect(result.estimateReasons).toEqual([]);
  });
});

describe('investmentReturnService dividend restoration', () => {
  const openingBuy = makeTrade({
    id: 'opening',
    date: '20251220',
    side: 'buy',
    name: '台積電',
    symbol: '2330',
    purchasePrice: 100,
    shares: 10,
  });
  const dividend = {
    id: 'div',
    sourceId: 'div',
    date: '20260120',
    name: '台積電',
    symbol: '2330',
    shares: 10,
    dividendPerShare: 5,
    amount: 50,
    expectedAmount: 50,
    account: '股票',
    ownership: 'personal' as const,
    lineNumber: 1,
    note: '',
    project: '',
  };
  const restoredCache = makeAdjustedCache(
    {
      '2330': {
        '20251231': 100,
        '20260115': 95,
        '20260131': 95,
      },
    },
    {
      '2330': [{ date: '20260115', cashPerShare: 5, factor: 0.95 }],
    },
  );

  it('offsets an ex-dividend drop at the opening boundary', () => {
    const result = computePortfolioPeriodReturn({
      trades: [openingBuy],
      priceCache: restoredCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.startValue).toBe(950);
    expect(result.endValue).toBe(950);
    expect(result.gain).toBe(0);
    expect(result.returnPercent).toBe(0);
    expect(result.estimated).toBe(false);
  });

  it('does not double count a dividend already embedded in adjusted prices', () => {
    const result = computePortfolioPeriodReturn({
      trades: [openingBuy],
      dividends: [dividend],
      priceCache: restoredCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.dividendFlows).toBe(0);
    expect(result.netFlows).toBe(0);
    expect(result.gain).toBe(0);
    expect(result.returnPercent).toBe(0);
  });

  it('deflates a buy before the ex-date so its contribution uses the same basis', () => {
    const result = computePortfolioPeriodReturn({
      trades: [makeTrade({
        id: 'buy-before-ex',
        date: '20260105',
        side: 'buy',
        name: '台積電',
        symbol: '2330',
        purchasePrice: 100,
        shares: 10,
      })],
      priceCache: restoredCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 31),
      today: new Date(2026, 1, 1),
    });

    expect(result.startValue).toBe(0);
    expect(result.endValue).toBe(950);
    expect(result.buyFlows).toBe(950);
    expect(result.netFlows).toBe(950);
    expect(result.gain).toBe(0);
    expect(result.returnPercent).toBe(0);
  });
});
