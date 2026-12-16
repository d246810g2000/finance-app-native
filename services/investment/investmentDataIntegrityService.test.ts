import {
  buildInvestmentIntegrity,
  groupIntegrityItemsBySeverity,
} from './investmentDataIntegrityService';
import type { StockFee, StockNoteIssue, StockTrade } from './stockTradeService';
import type { PortfolioQualityIssue, StockPosition } from './portfolioService';

function makeTrade(partial: Partial<StockTrade> & Pick<StockTrade, 'id' | 'sourceId' | 'date' | 'side' | 'name'>): StockTrade {
  return {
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

function makePosition(partial: Partial<StockPosition> & Pick<StockPosition, 'id' | 'name' | 'account'>): StockPosition {
  return {
    ownership: 'personal',
    shares: 10,
    averageCost: 100,
    totalCost: 1000,
    ...partial,
  };
}

describe('investmentDataIntegrityService', () => {
  const trade = makeTrade({
    id: 'buy:1',
    sourceId: 'buy',
    date: '20260105',
    side: 'buy',
    name: '台積電',
    symbol: '2330',
    note: '台積電 100 10股',
  });

  it('lists an unmatched fee with its source record for traceability', () => {
    const fees: StockFee[] = [
      {
        id: 'fee-1',
        sourceId: 'fee-1',
        date: '20260105',
        amount: 30,
        note: '台積電 100 10股',
        account: '大戶 DAWHO',
        ownership: 'personal',
        matchedTradeIds: [],
      },
      {
        id: 'fee-2',
        sourceId: 'fee-2',
        date: '20260105',
        amount: 20,
        note: '台積電 100 10股',
        account: '大戶 DAWHO',
        ownership: 'personal',
        matchedTradeIds: ['buy:1'],
      },
    ];

    const result = buildInvestmentIntegrity({
      trades: [trade],
      fees,
      issues: [],
      qualityIssues: [],
    });

    const feesItems = result.items.filter(item => item.kind === 'unmatched_fee');
    expect(feesItems).toHaveLength(1);
    expect(feesItems[0]).toMatchObject({
      amount: 30,
      sourceIds: ['fee-1'],
      severity: 'warning',
      account: '大戶 DAWHO',
    });
    expect(result.warningCount).toBe(1);
  });

  it('keeps matched capital losses as informational items linked to the trade', () => {
    const result = buildInvestmentIntegrity({
      trades: [{
        ...trade,
        id: 'sell:1',
        sourceId: 'sell',
        side: 'sell',
        salePrice: 80,
        costPrice: 100,
        note: '台積電 100->80 10股',
      }],
      fees: [],
      capitalLosses: [{
        id: 'loss-1:loss',
        sourceId: 'loss-1:loss',
        date: '20260105',
        amount: 200,
        note: '台積電 100->80 10股',
        account: '大戶 DAWHO',
        ownership: 'personal',
        matchedTradeIds: ['sell:1'],
      }],
      issues: [],
      qualityIssues: [],
    });

    expect(result.items).toEqual([
      expect.objectContaining({
        kind: 'capital_loss',
        severity: 'info',
        amount: 200,
        sourceIds: ['loss-1:loss', 'sell'],
      }),
    ]);
    expect(result.infoCount).toBe(1);
  });

  it('flags missing and stale prices with the records that built the holding', () => {
    const result = buildInvestmentIntegrity({
      trades: [trade],
      fees: [],
      issues: [],
      qualityIssues: [],
      positions: [
        makePosition({ id: '股票¦2330', name: '台積電', symbol: '2330', account: '股票' }),
        makePosition({
          id: '股票¦2317',
          name: '鴻海',
          symbol: '2317',
          account: '股票',
          marketValue: 900,
        }),
      ],
      staleSymbols: ['2317'],
    });

    expect(result.items.map(item => item.kind).sort()).toEqual(['missing_price', 'stale_price']);
    expect(result.items.find(item => item.kind === 'missing_price')).toMatchObject({
      severity: 'warning',
      sourceIds: ['buy'],
      symbol: '2330',
    });
  });

  it('keeps unknown-currency and unsupported corporate actions as errors', () => {
    const issues: StockNoteIssue[] = [
      {
        id: 'fx',
        sourceId: 'fx',
        date: '20260105',
        side: 'fee',
        amount: 10,
        account: '大戶 DAWHO',
        note: 'AAPL 100 10股',
        reasons: ['unknown_currency'],
        expectedFormat: '—',
      },
      {
        id: 'split',
        sourceId: 'split',
        date: '20260106',
        side: 'corporate_action',
        amount: 0,
        account: '股票',
        note: '台積電 分割',
        reasons: ['unsupported_corporate_action'],
        expectedFormat: '—',
      },
    ];

    const result = buildInvestmentIntegrity({
      trades: [],
      fees: [],
      issues,
      qualityIssues: [],
    });

    expect(result.items.map(item => item.kind).sort()).toEqual([
      'unknown_currency',
      'unsupported_corporate_action',
    ]);
    expect(result.errorCount).toBe(2);
  });

  it('links a FIFO quality issue back to its trade note and source record', () => {
    const issue: PortfolioQualityIssue = {
      id: 'unmatched',
      kind: 'unmatched_sell',
      tradeId: 'sell:1',
      date: '20260110',
      name: '台積電',
      account: '股票',
      ownership: 'personal',
      shares: 10,
      unmatchedShares: 10,
      message: '賣出 10 股缺少買進批次',
    };
    const result = buildInvestmentIntegrity({
      trades: [{
        ...trade,
        id: 'sell:1',
        sourceId: 'sell-src',
        side: 'sell',
        salePrice: 120,
        costPrice: 100,
        note: '台積電 100->120 10股',
      }],
      fees: [],
      issues: [],
      qualityIssues: [issue],
    });

    expect(result.items[0]).toMatchObject({
      kind: 'unmatched_sell',
      severity: 'error',
      sourceIds: ['sell-src'],
      note: '台積電 100->120 10股',
      title: '超額賣出／缺買進批次',
    });
  });
});

describe('investment integrity presentation', () => {
  const trade = makeTrade({
    id: 'buy:1',
    sourceId: 'buy',
    date: '20260105',
    side: 'buy',
    name: '台積電',
    symbol: '2330',
    note: '台積電 100 10股',
  });

  it('gives plain-language titles and a next step for each item', () => {
    const issues: StockNoteIssue[] = [
      {
        id: 'pair',
        sourceId: 'pair',
        date: '20260106',
        side: 'sell',
        amount: 1000,
        account: '股票',
        note: '台積電 100 80 10股',
        reasons: ['missing_sell_prices'],
        expectedFormat: '台積電 100->80 10股',
      },
    ];
    const result = buildInvestmentIntegrity({
      trades: [trade],
      fees: [],
      capitalLosses: [{
        id: 'loss-1:loss',
        sourceId: 'loss-1:loss',
        date: '20260105',
        amount: 200,
        note: '台積電 100->80 10股',
        account: '大戶 DAWHO',
        ownership: 'personal',
        matchedTradeIds: [],
      }],
      issues,
      qualityIssues: [],
    });

    const noteItem = result.items.find(item => item.kind === 'missing_sell_prices');
    expect(noteItem).toMatchObject({ title: '缺成本價／賣出價' });
    expect(noteItem?.title).not.toContain('->');
    expect(noteItem?.nextStep).toContain('AndroMoney');

    const lossItem = result.items.find(item => item.kind === 'capital_loss');
    expect(lossItem?.title).toBe('投資虧損（已計入損益）');
    expect(lossItem?.detail).not.toContain('非費用');
    expect(lossItem?.nextStep).toBeTruthy();
  });

  it('groups items by severity order with labels and counts', () => {
    const result = buildInvestmentIntegrity({
      trades: [trade],
      fees: [],
      capitalLosses: [{
        id: 'loss-1:loss',
        sourceId: 'loss-1:loss',
        date: '20260105',
        amount: 200,
        note: '台積電 100->80 10股',
        account: '大戶 DAWHO',
        ownership: 'personal',
        matchedTradeIds: [],
      }],
      issues: [{
        id: 'fx',
        sourceId: 'fx',
        date: '20260105',
        side: 'fee',
        amount: 10,
        account: '大戶 DAWHO',
        note: 'AAPL 100 10股',
        reasons: ['unknown_currency'],
        expectedFormat: '—',
      }],
      positions: [
        makePosition({ id: '股票¦2330', name: '台積電', symbol: '2330', account: '股票' }),
      ],
      qualityIssues: [{
        id: 'unmatched',
        kind: 'unmatched_sell',
        tradeId: 'sell:1',
        date: '20260110',
        name: '台積電',
        account: '股票',
        ownership: 'personal',
        shares: 10,
        unmatchedShares: 10,
        message: '賣出 10 股缺少買進批次',
      }],
    });

    const groups = groupIntegrityItemsBySeverity(result.items);
    expect(groups.map(group => group.severity)).toEqual(['error', 'warning', 'info']);
    expect(groups.map(group => group.label)).toEqual(['錯誤', '警告', '提示']);
    expect(groups.map(group => group.items.length)).toEqual([2, 1, 1]);
  });
});
