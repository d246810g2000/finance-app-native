import { buildInvestmentScreenData, getEarliestInvestmentDate } from './investmentViewModel';
import { RawRecord } from '../../types';
import { StockPriceCache } from '../../services/investment/stockPriceService';
import type { StockInfoCache } from '../../services/investment/stockInfoService';

function buyRecord(id: string, date: string, account = '股票'): RawRecord {
  return {
    id,
    '日期': date,
    '分類': '轉帳',
    '收款(轉入)': account,
    '付款(轉出)': '現金',
    '金額': '1000',
    '幣別': 'TWD',
    '備註': '台積電 1000 1股',
  };
}

describe('investment screen view model', () => {
  it('values current holdings from full history while listing only date-range trades', () => {
    const priceCache: StockPriceCache = {
      version: 1,
      syncedAt: null,
      prices: { '2330': { '20260824': 2000 } },
    };
    const result = buildInvestmentScreenData({
      records: [
        buyRecord('old', '20240102'),
        buyRecord('recent', '20260803'),
      ],
      ownership: 'all',
      infoCache: null,
      priceCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
    });

    expect(result.currentHoldings).toHaveLength(1);
    expect(result.currentHoldings[0]).toMatchObject({
      symbol: '2330',
      shares: 2,
      marketValue: 4000,
    });
    expect(result.rangeFilteredTrades).toHaveLength(1);
    expect(result.portfolio.positions[0].shares).toBe(2);
  });

  it('filters current holdings and asset timeline by account scope', () => {
    const records = [
      buyRecord('personal', '20260102'),
      buyRecord('shared', '20260202', '共享股票帳戶'),
    ];
    const priceCache: StockPriceCache = {
      version: 1,
      syncedAt: null,
      prices: { '2330': { '20260824': 2000 } },
    };
    const input = {
      records,
      infoCache: null as StockInfoCache | null,
      priceCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
    };

    const all = buildInvestmentScreenData({ ...input, ownership: 'all' });
    const personal = buildInvestmentScreenData({ ...input, ownership: 'personal' });
    const shared = buildInvestmentScreenData({ ...input, ownership: 'shared' });

    expect(all.currentHoldings[0].shares).toBe(2);
    expect(personal.currentHoldings[0].shares).toBe(1);
    expect(shared.currentHoldings[0].shares).toBe(1);
    expect(all.assetTimeline.at(-1)?.value).toBe(4000);
    expect(personal.assetTimeline.at(-1)?.value).toBe(2000);
    expect(shared.assetTimeline.at(-1)?.value).toBe(2000);
    expect(all.pnl.rows[0].shares).toBe(2);
    expect(personal.pnl.rows[0].shares).toBe(1);
    expect(shared.pnl.rows[0].shares).toBe(1);
    expect(all.pnl.summary.marketValue).toBe(4000);
    expect(personal.pnl.summary.marketValue).toBe(2000);
    expect(shared.pnl.summary.marketValue).toBe(2000);
  });

  it('surfaces FIFO quality issues from the portfolio', () => {
    const sellRecord: RawRecord = {
      id: 'sell',
      '日期': '20260202',
      '分類': '轉帳',
      '收款(轉入)': '現金',
      '付款(轉出)': '股票',
      '金額': '100000',
      '幣別': 'TWD',
      '備註': '台積電 1000->2000 100股',
    };

    const incomeRecord: RawRecord = {
      id: 'sell-gain',
      '日期': '20260202',
      '分類': '投資收入',
      '子分類': '股票',
      '收款(轉入)': '現金',
      '付款(轉出)': '',
      '金額': '100000',
      '幣別': 'TWD',
      '備註': '台積電 1000->2000 100股',
    };

    const result = buildInvestmentScreenData({
      records: [sellRecord, incomeRecord],
      ownership: 'all',
      infoCache: null,
      priceCache: null,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
    });

    expect(result.qualityIssues).toEqual([
      expect.objectContaining({ kind: 'unmatched_sell', unmatchedShares: 100 }),
    ]);
  });

  it('surfaces fee rows that could not be matched to the filtered trades', () => {
    const feeRecord = (id: string, amount: string, note: string): RawRecord => ({
      id,
      '日期': '20260803',
      '分類': '理財投資',
      '子分類': '手續費',
      '收款(轉入)': '',
      '付款(轉出)': '大戶 DAWHO',
      '金額': amount,
      '幣別': 'TWD',
      '備註': note,
    });

    const result = buildInvestmentScreenData({
      records: [
        buyRecord('buy-1', '20260803'),
        feeRecord('fee-matched', '20', '台積電 1000 1股'),
        feeRecord('fee-unmatched', '30', ''),
      ],
      ownership: 'all',
      infoCache: null,
      priceCache: null,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
    });

    expect(result.filteredTrades[0].fee).toBe(20);
    expect(result.portfolio.totalFees).toBe(20);
    expect(result.unmatchedFees).toEqual([
      expect.objectContaining({ id: 'fee-unmatched', amount: 30 }),
    ]);
  });

  it('stops the asset timeline at today when the range ends in the future', () => {
    const result = buildInvestmentScreenData({
      records: [buyRecord('buy', '20260115')],
      ownership: 'all',
      infoCache: null,
      priceCache: null,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
      today: new Date(2026, 2, 15),
    });

    expect(result.assetTimeline.map(point => point.month)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
    ]);
  });

  it('ignores shares bought today for day P&L and period returns', () => {
    const priceCache: StockPriceCache = {
      version: 1,
      syncedAt: null,
      prices: {
        '2330': {
          '20260727': 1000,
          '20260728': 1000,
          '20260729': 1000,
          '20260730': 1000,
          '20260731': 1000,
          '20260803': 1100,
        },
      },
    };

    const result = buildInvestmentScreenData({
      records: [
        buyRecord('old', '20260102'),
        buyRecord('today', '20260803'),
      ],
      ownership: 'all',
      infoCache: null,
      priceCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
      today: new Date(2026, 7, 3),
    });

    expect(result.currentHoldings[0].shares).toBe(2);
    expect(result.portfolio.positions[0].shares).toBe(2);
    // 昨天只持有 1 股，今天買的第 2 股不能吃到昨收→今收的漲幅。
    expect(result.insights.dayPnl).toBe(100);
    expect(result.pnl.rows[0].return5d).toBe(10);
  });

  it('computes a Modified Dietz period return for the selected range', () => {
    const priceCache: StockPriceCache = {
      version: 3,
      syncedAt: null,
      prices: { '2330': { '20251231': 1000, '20260331': 1100 } },
    };
    const result = buildInvestmentScreenData({
      records: [buyRecord('opening', '20251201')],
      ownership: 'all',
      infoCache: null,
      priceCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 2, 31),
      today: new Date(2026, 3, 1),
    });

    expect(result.periodReturn).toMatchObject({
      startValue: 1000,
      endValue: 1100,
      netFlows: 0,
      gain: 100,
      returnPercent: 10,
      startDate: '20260101',
      endDate: '20260331',
    });
  });

  it('reports stale and failed quotes for held symbols', () => {    const priceCache: StockPriceCache = {
      version: 3,
      syncedAt: '2026-08-20T09:00:00.000Z',
      prices: { '2330': { '20260820': 2000 } },
      meta: {
        '2330': {
          lastAttemptAt: '2026-08-20T09:00:00.000Z',
          lastQuoteDate: '20260820',
          lastError: 'offline',
          failureCount: 1,
        },
      },
    };

    const result = buildInvestmentScreenData({
      records: [buyRecord('old', '20240102')],
      ownership: 'all',
      infoCache: null,
      priceCache,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
      today: new Date(2026, 8, 1),
    });

    expect(result.quoteFreshness).toMatchObject({
      total: 1,
      stale: 1,
      failed: 1,
    });
    expect(result.quoteFreshness.staleSymbols).toEqual(['2330']);
    expect(result.stalePositions).toHaveLength(1);
  });

  it('finds the earliest investment date for price backfill', () => {
    const records = [
      buyRecord('personal', '20240102'),
      buyRecord('shared', '20230102', '共享股票帳戶'),
    ];

    expect(getEarliestInvestmentDate({ records, ownership: 'all' })).toBe('20230102');
    expect(getEarliestInvestmentDate({ records, ownership: 'personal' })).toBe('20240102');
    expect(getEarliestInvestmentDate({ records, ownership: 'shared' })).toBe('20230102');
  });

  it('builds the integrity center items for the selected scope', () => {
    const result = buildInvestmentScreenData({
      records: [buyRecord('buy', '20260102')],
      ownership: 'all',
      infoCache: null,
      priceCache: null,
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 11, 31),
    });

    expect(result.integrity.items).toEqual([
      expect.objectContaining({
        kind: 'missing_price',
        sourceIds: ['buy'],
      }),
    ]);
    expect(result.integrity.warningCount).toBe(1);
  });
});
