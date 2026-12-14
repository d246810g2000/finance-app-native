import {
  buildInvestmentValuation,
  formatValuationDate,
} from './investmentValuationService';
import type { StockPriceCache } from './stockPriceService';
import type { RawRecord } from '../../types';

function buyRecord(id: string, date: string, account = '股票', note = '台積電 1000 1股'): RawRecord {
  return {
    id,
    '日期': date,
    '分類': '轉帳',
    '收款(轉入)': account,
    '付款(轉出)': '現金',
    '金額': '1000',
    '幣別': 'TWD',
    '備註': note,
  };
}

const cache: StockPriceCache = {
  version: 1,
  syncedAt: null,
  prices: { '2330': { '20261030': 3000 } },
};

describe('investment valuation', () => {
  it('adds unrealized P&L on top of the cost already sitting in the brokerage balance', () => {
    const valuation = buildInvestmentValuation(
      [buyRecord('a', '20240102'), buyRecord('b', '20240103')],
      cache,
    );

    expect(valuation.hasHoldings).toBe(true);
    expect(valuation.cost).toBe(2000);
    expect(valuation.marketValue).toBe(6000);
    // 帳面淨資產已含成本 2000，所以只把 4000 的未實現損益加上去。
    expect(valuation.unrealizedPnl).toBe(4000);
    expect(valuation.pricedCount).toBe(1);
    expect(valuation.unpricedCount).toBe(0);
    expect(valuation.asOfDate).toBe('20261030');
  });

  it('reports buy fees already expensed in cash so net worth is not charged twice', () => {
    const feeRecord: RawRecord = {
      id: 'fee',
      '日期': '20240102',
      '分類': '理財投資',
      '子分類': '手續費',
      '付款(轉出)': '現金',
      '金額': '20',
      '幣別': 'TWD',
      '備註': '台積電 1000 1股',
    };

    const valuation = buildInvestmentValuation(
      [buyRecord('a', '20240102'), feeRecord],
      cache,
    );

    expect(valuation.cost).toBe(1020);
    expect(valuation.unrealizedPnl).toBe(1980);
    // 現金已扣 20 元手續費；帳面淨資產再加未實現時要把這 20 元加回，避免重複扣。
    expect(valuation.heldBuyFees).toBe(20);
  });

  it('only adds back buy fees of priced positions to net worth', () => {
    const records: RawRecord[] = [
      buyRecord('a', '20240102', '股票', '台積電 1000 1股'),
      { ...buyRecord('b', '20240102', '股票', '鴻海 100 2股'), '金額': '200' },
      {
        id: 'fee-tsmc',
        '日期': '20240102',
        '分類': '理財投資',
        '子分類': '手續費',
        '付款(轉出)': '現金',
        '金額': '20',
        '幣別': 'TWD',
        '備註': '台積電 1000 1股',
      },
      {
        id: 'fee-honhai',
        '日期': '20240102',
        '分類': '理財投資',
        '子分類': '手續費',
        '付款(轉出)': '現金',
        '金額': '30',
        '幣別': 'TWD',
        '備註': '鴻海 100 2股',
      },
    ];

    const valuation = buildInvestmentValuation(records, cache);

    expect(valuation.cost).toBe(1250);
    expect(valuation.pricedCount).toBe(1);
    expect(valuation.unpricedCount).toBe(1);
    // 全部持股內的買進費仍是 50，供明細使用。
    expect(valuation.heldBuyFees).toBe(50);
    // 缺價持倉的成本已用成本計入市值，30 元手續費不需再加回。
    expect(valuation.pricedHeldBuyFees).toBe(20);
  });

  it('falls back to cost and counts missing quotes instead of reporting zero value', () => {
    const valuation = buildInvestmentValuation([buyRecord('a', '20240102')], null);

    expect(valuation.cost).toBe(1000);
    expect(valuation.marketValue).toBe(1000);
    expect(valuation.unrealizedPnl).toBe(0);
    expect(valuation.pricedCount).toBe(0);
    expect(valuation.unpricedCount).toBe(1);
    expect(valuation.asOfDate).toBeNull();
  });

  it('only values securities accounts inside the requested scope', () => {
    const records = [
      buyRecord('personal', '20240102', '股票'),
      buyRecord('shared', '20240102', '共享股票帳戶'),
    ];

    const shared = buildInvestmentValuation(records, cache, { accounts: ['共享股票帳戶'] });
    expect(shared.cost).toBe(1000);
    expect(shared.accounts.map((row) => row.account)).toEqual(['共享股票帳戶']);

    const personal = buildInvestmentValuation(records, cache, { accounts: ['股票'] });
    expect(personal.cost).toBe(1000);
    expect(personal.marketValue).toBe(3000);

    expect(buildInvestmentValuation(records, cache, { accounts: ['富邦銀行'] }).hasHoldings).toBe(false);
  });

  it('formats the quote date for the card label', () => {
    expect(formatValuationDate('20261030')).toBe('10/30');
    expect(formatValuationDate(null)).toBeNull();
    expect(formatValuationDate('bad')).toBeNull();
  });

  it('reports stale held quotes so net worth can label old prices', () => {
    const staleCache: StockPriceCache = {
      version: 3,
      syncedAt: null,
      prices: { '2330': { '20260701': 3000 } },
    };

    const valuation = buildInvestmentValuation(
      [buyRecord('a', '20240102')],
      staleCache,
      { today: new Date(2026, 8, 1) },
    );

    expect(valuation.staleCount).toBe(1);
    expect(valuation.pricedCount).toBe(1);
  });
});
