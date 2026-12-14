import { buildPortfolioInsights, StockPosition } from './portfolioService';

function makePosition(partial: Partial<StockPosition> & Pick<StockPosition, 'id' | 'name'>): StockPosition {
  return {
    account: '股票',
    ownership: 'personal',
    shares: 100,
    averageCost: 100,
    totalCost: 10000,
    ...partial,
  };
}

describe('buildPortfolioInsights allocation merge', () => {
  it('merges the same symbol across accounts for allocation and movers', () => {
    const positions: StockPosition[] = [
      makePosition({
        id: 'personal¦股票¦台積電',
        name: '台積電',
        symbol: '2330',
        ownership: 'personal',
        account: '股票',
        shares: 50,
        marketValue: 100000,
        totalCost: 80000,
        averageCost: 1600,
        latestPrice: 2000,
        latestPriceDate: '20260822',
        unrealizedPnl: 20000,
      }),
      makePosition({
        id: 'shared¦共享股票帳戶¦台積電',
        name: '台積電',
        symbol: '2330',
        ownership: 'shared',
        account: '共享股票帳戶',
        shares: 30,
        marketValue: 60000,
        totalCost: 45000,
        averageCost: 1500,
        latestPrice: 2000,
        latestPriceDate: '20260822',
        unrealizedPnl: 15000,
      }),
      makePosition({
        id: 'personal¦股票¦鴻海',
        name: '鴻海',
        symbol: '2317',
        shares: 100,
        marketValue: 40000,
        totalCost: 35000,
        averageCost: 350,
        latestPrice: 400,
        latestPriceDate: '20260822',
        unrealizedPnl: 5000,
      }),
    ];

    const insights = buildPortfolioInsights(positions, [], {
      '2330': { symbol: '2330', date: '20260821', close: 1900 },
      '2317': { symbol: '2317', date: '20260821', close: 390 },
    });

    const tsmc = insights.allocation.find(item => item.id === '2330');
    expect(tsmc).toBeDefined();
    expect(tsmc?.value).toBe(160000);
    expect(insights.allocation.filter(item => item.name.includes('台積電'))).toHaveLength(1);

    const tsmcMover = insights.movers.find(item => item.symbol === '2330');
    expect(tsmcMover?.shares).toBe(80);
    expect(tsmcMover?.change).toBe((2000 - 1900) * 80);
    expect(insights.movers.filter(item => item.symbol === '2330')).toHaveLength(1);
    expect(insights.dayValuedAt).toBe('20260822');
    expect(insights.dayValuedFrom).toBe('20260822');
    expect(insights.dayPnlMixedDates).toBe(false);
  });

  it('flags day P&L built from more than one quote date', () => {
    const positions: StockPosition[] = [
      makePosition({
        id: 'personal¦股票¦A',
        name: 'A',
        symbol: 'A',
        shares: 10,
        totalCost: 1000,
        marketValue: 1100,
        latestPrice: 110,
        latestPriceDate: '20260822',
        unrealizedPnl: 100,
      }),
      makePosition({
        id: 'personal¦股票¦B',
        name: 'B',
        symbol: 'B',
        shares: 10,
        totalCost: 1000,
        marketValue: 1050,
        latestPrice: 105,
        latestPriceDate: '20260821',
        unrealizedPnl: 50,
      }),
      makePosition({
        id: 'personal¦股票¦C',
        name: 'C',
        symbol: 'C',
        shares: 10,
        totalCost: 1000,
        latestPrice: 100,
        latestPriceDate: '20260820',
      }),
    ];

    const insights = buildPortfolioInsights(positions, [], {
      A: { symbol: 'A', date: '20260821', close: 100 },
      B: { symbol: 'B', date: '20260820', close: 100 },
    });

    expect(insights.dayValuedFrom).toBe('20260821');
    expect(insights.dayValuedAt).toBe('20260822');
    expect(insights.dayPnlMixedDates).toBe(true);
  });

  it('excludes shares bought today from the previous-close day P&L', () => {
    const position = makePosition({
      id: 'personal¦股票¦A',
      name: 'A',
      symbol: 'A',
      shares: 100,
      totalCost: 10000,
      marketValue: 11000,
      latestPrice: 110,
      latestPriceDate: '20260822',
      unrealizedPnl: 1000,
    });
    const previousQuotes = { A: { symbol: 'A', date: '20260821', close: 100 } };

    const noPriorShares = buildPortfolioInsights(
      [position],
      [],
      previousQuotes,
      new Map([[position.id, 0]]),
    );
    expect(noPriorShares.movers).toEqual([]);
    expect(noPriorShares.dayPnl).toBe(0);

    const heldSinceYesterday = buildPortfolioInsights(
      [position],
      [],
      previousQuotes,
      new Map([[position.id, 100]]),
    );
    expect(heldSinceYesterday.movers[0]).toMatchObject({ shares: 100, change: 1000 });
    expect(heldSinceYesterday.dayPnl).toBe(1000);
  });
});
