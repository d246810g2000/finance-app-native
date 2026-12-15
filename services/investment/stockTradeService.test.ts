import { RawRecord } from '../../types';
import {
  deriveStockData,
  normalizeStockNoteLines,
  StockTrade,
} from './stockTradeService';
import { buildPortfolio, buildPortfolioInsights } from './portfolioService';

const buyRecord = (overrides: Partial<RawRecord> = {}): RawRecord => ({
  id: 'buy-1',
  '日期': '20260801',
  '時間': '',
  '分類': '轉帳',
  '子分類': '一般轉帳',
  '收款(轉入)': '股票',
  '付款(轉出)': '大戶 DAWHO',
  '金額': '25000',
  '幣別': 'TWD',
  '商家(公司)': '',
  '專案': '',
  '備註': '鴻海 250 100股',
  ...overrides,
} as RawRecord);

const feeRecord = (overrides: Partial<RawRecord> = {}): RawRecord => ({
  id: 'fee-1',
  '日期': '20260801',
  '時間': '',
  '分類': '理財投資',
  '子分類': '手續費',
  '收款(轉入)': '',
  '付款(轉出)': '大戶 DAWHO',
  '金額': '20',
  '幣別': 'TWD',
  '商家(公司)': '',
  '專案': '',
  '備註': '鴻海 250 100股',
  ...overrides,
} as RawRecord);

const sellRecord = (overrides: Partial<RawRecord> = {}): RawRecord => ({
  id: 'sell-1',
  '日期': '20260810',
  '時間': '',
  '分類': '轉帳',
  '子分類': '一般轉帳',
  '收款(轉入)': '大戶 DAWHO',
  '付款(轉出)': '股票',
  '金額': '25000',
  '幣別': 'TWD',
  '商家(公司)': '',
  '專案': '',
  '備註': '鴻海 250->255 100股',
  ...overrides,
} as RawRecord);

describe('stock note parsing', () => {
  it('parses the standard buy note', () => {
    const { trades, issues } = deriveStockData([buyRecord()]);

    expect(issues).toHaveLength(0);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      sourceId: 'buy-1',
      side: 'buy',
      name: '鴻海',
      symbol: '2317',
      shares: 100,
      purchasePrice: 250,
      ownership: 'personal',
    });
  });

  it('parses the standard sell note with cost and sale prices', () => {
    const { trades, issues } = deriveStockData([sellRecord()]);

    expect(issues).toHaveLength(0);
    expect(trades[0]).toMatchObject({
      side: 'sell',
      shares: 100,
      costPrice: 250,
      salePrice: 255,
    });
  });

  it('still parses legacy prefixed buy notes', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({ '備註': '買入：鴻海 250 100股' }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0]).toMatchObject({ name: '鴻海', purchasePrice: 250, shares: 100 });
  });

  it('parses ticker-style buy notes like 0050 84.2 500股', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({ id: 'buy-0050', '金額': '42100', '備註': '0050 84.2 500股' }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0]).toMatchObject({
      name: '0050',
      symbol: '0050',
      purchasePrice: 84.2,
      shares: 500,
    });
  });

  it('parses names that end with digits like 元大台灣50', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({ id: 'buy-0050-name', '金額': '42100', '備註': '元大台灣50 84.2 500股' }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0]).toMatchObject({
      name: '元大台灣50',
      symbol: '0050',
      purchasePrice: 84.2,
      shares: 500,
    });
  });

  it('parses ticker-style sell notes', () => {
    const { trades, issues } = deriveStockData([
      sellRecord({ id: 'sell-0050', '金額': '40000', '備註': '0050 80->84.2 500股' }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0]).toMatchObject({
      name: '0050',
      symbol: '0050',
      costPrice: 80,
      salePrice: 84.2,
      shares: 500,
    });
  });

  it('validates a sell transfer against cost price, not sale proceeds', () => {
    const { trades, issues } = deriveStockData([
      sellRecord({ '金額': '25500' }),
    ]);

    expect(trades).toHaveLength(0);
    expect(issues[0].reasons).toContain('amount_mismatch');
  });

  it('converts foreign-currency trades and cash rows to TWD', () => {
    const { trades, dividends, fees, issues } = deriveStockData([
      buyRecord({ '幣別': 'USD', '金額': '1000', '備註': 'AAPL 100 10股' }),
      feeRecord({ id: 'fee-usd', '幣別': 'USD', '金額': '1', '備註': 'AAPL 100 10股' }),
      {
        id: 'div-usd',
        '日期': '20260805',
        '分類': '投資收入',
        '子分類': '股息',
        '收款(轉入)': '大戶 DAWHO',
        '付款(轉出)': '',
        '金額': '5',
        '幣別': 'USD',
        '備註': 'AAPL 股息 0.5 10股',
      } as RawRecord,
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0]).toMatchObject({
      purchasePrice: 100 * 32.2755,
      amount: 32275,
      sourceAmount: 32276,
      fee: 32,
    });
    expect(fees[0]).toMatchObject({ amount: 32, matchedTradeIds: ['buy-1:1'] });
    expect(dividends[0]).toMatchObject({
      dividendPerShare: 0.5 * 32.2755,
      amount: 161,
      expectedAmount: 161.38,
    });
  });

  it('flags an unknown currency instead of treating it as 1:1 TWD', () => {
    const { trades, fees, issues } = deriveStockData([
      buyRecord({ '幣別': 'XYZ', '金額': '1000' }),
      feeRecord({ id: 'fee-xyz', '幣別': 'XYZ', '金額': '1' }),
    ]);

    expect(trades).toHaveLength(0);
    expect(fees).toHaveLength(0);
    expect(issues.map(issue => issue.reasons)).toEqual([
      ['unknown_currency'],
      ['unknown_currency'],
    ]);
  });

  it('converts Chinese numeral board lots', () => {
    expect(normalizeStockNoteLines('友達 17.95 五張')).toEqual(['友達 17.95 五張']);
    const { trades, issues } = deriveStockData([
      buyRecord({ id: 'buy-lot', '金額': '89750', '備註': '友達 17.95 五張' }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0].shares).toBe(5000);
    expect(trades[0].symbol).toBe('2409');
  });

  it('strips zero-width space so 台達電 still resolves to 2308', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({
        id: 'buy-delta-zwsp',
        '收款(轉入)': '共享股票帳戶',
        '付款(轉出)': '共享樂天帳戶',
        '金額': '3630',
        '備註': '\u200b台達電 1815 2股',
      }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades).toHaveLength(1);
    expect(trades[0].name).toBe('台達電');
    expect(trades[0].symbol).toBe('2308');
  });

  it('converts compound Chinese numeral board lots', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({
        id: 'buy-twenty-lots',
        '金額': '359000',
        '備註': '友達 17.95 二十張',
      }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0].shares).toBe(20000);
  });

  it('parses multiple lines and validates their combined amount', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({
        id: 'multi',
        '金額': '35000',
        '備註': '鴻海 250 100股\\n台積電 1000 10股',
      }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades).toHaveLength(2);
    expect(trades.map(trade => trade.symbol)).toEqual(['2317', '2330']);
  });

  it('flags an empty note without creating a holding', () => {
    const { trades, issues } = deriveStockData([buyRecord({ '備註': '' })]);

    expect(trades).toHaveLength(0);
    expect(issues[0].reasons).toEqual(['missing_note']);
  });

  it('requires both cost and sale price for a sell', () => {
    const { trades, issues } = deriveStockData([
      sellRecord({ '備註': '鴻海 255 100股 賣出' }),
    ]);

    expect(trades).toHaveLength(0);
    expect(issues[0].reasons).toContain('missing_sell_prices');
  });

  it('flags an amount mismatch instead of importing it silently', () => {
    const { trades, issues } = deriveStockData([buyRecord({ '金額': '99999' })]);

    expect(trades).toHaveLength(0);
    expect(issues[0].reasons).toContain('amount_mismatch');
  });

  it('floors each fill principal like Taiwan broker 成交價金 (元以下捨去)', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({
        id: 'buy-floor',
        '金額': '4895',
        '備註': '兆豐金 49.95 98股',
      }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0].amount).toBe(4895);
    expect(49.95 * 98).toBeCloseTo(4895.1, 10);
  });

  it('sums floored per-line principals for multi-line buys', () => {
    // 251.5×21 = 5281.5 → 5281; 50.4×102 = 5140.8 → 5140
    const { trades, issues } = deriveStockData([
      buyRecord({
        id: 'buy-multi-floor',
        '收款(轉入)': '共享股票帳戶',
        '付款(轉出)': '共享樂天帳戶',
        '金額': '21506',
        '備註': '台達電 1815 2股\\n鴻海 251.5 21股\\n台積電 2485 3股\\n兆豐金 50.4 102股',
      }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades.map(t => t.amount)).toEqual([3630, 5281, 7455, 5140]);
    expect(trades.reduce((sum, t) => sum + t.amount, 0)).toBe(21506);
  });

  it('parses dividend income notes into dividends counted as realized cash', () => {
    const { trades, dividends, issues } = deriveStockData([
      {
        id: 'div-1',
        '日期': '20260709',
        '時間': '',
        '分類': '投資收入',
        '子分類': '股息',
        '收款(轉入)': '共享樂天帳戶',
        '付款(轉出)': '',
        '金額': '255',
        '幣別': 'TWD',
        '商家(公司)': '',
        '專案': '投資股票',
        '備註': '台積電 股息 5 51股',
      } as RawRecord,
    ]);

    expect(trades).toHaveLength(0);
    expect(issues).toHaveLength(0);
    expect(dividends).toHaveLength(1);
    expect(dividends[0]).toMatchObject({
      name: '台積電',
      symbol: '2330',
      shares: 51,
      dividendPerShare: 5,
      amount: 255,
      ownership: 'shared',
      account: '共享樂天帳戶',
    });
  });

  it('allows small fee deltas on dividend amounts', () => {
    const { dividends, issues } = deriveStockData([
      {
        id: 'div-fee',
        '日期': '20250731',
        '時間': '',
        '分類': '投資收入',
        '子分類': '股息',
        '收款(轉入)': '大戶 DAWHO',
        '付款(轉出)': '',
        '金額': '11590',
        '幣別': 'TWD',
        '商家(公司)': '',
        '專案': '投資股票',
        '備註': '鴻海 股息 5.8 2000股',
      } as RawRecord,
    ]);

    expect(issues).toHaveLength(0);
    expect(dividends[0].amount).toBe(11590);
    expect(dividends[0].expectedAmount).toBe(11600);
  });

  it('parses legacy dividend notes like 台積電 15股 5元', () => {
    const { dividends, issues } = deriveStockData([
      {
        id: 'div-legacy',
        '日期': '20260109',
        '時間': '',
        '分類': '投資收入',
        '子分類': '股息',
        '收款(轉入)': 'iLEO 數位帳戶',
        '付款(轉出)': '',
        '金額': '75',
        '幣別': 'TWD',
        '商家(公司)': '',
        '專案': '投資股票',
        '備註': '台積電 15股 5元',
      } as RawRecord,
    ]);

    expect(issues).toHaveLength(0);
    expect(dividends[0]).toMatchObject({
      name: '台積電',
      shares: 15,
      dividendPerShare: 5,
      amount: 75,
      ownership: 'personal',
    });
  });

  it('flags unparsable dividend notes for repair', () => {
    const { dividends, issues } = deriveStockData([
      {
        id: 'div-bad',
        '日期': '20260709',
        '時間': '',
        '分類': '投資收入',
        '子分類': '股息',
        '收款(轉入)': 'Line bank',
        '付款(轉出)': '',
        '金額': '180',
        '幣別': 'TWD',
        '商家(公司)': '',
        '專案': '投資股票',
        '備註': '台積電股息',
      } as RawRecord,
    ]);

    expect(dividends).toHaveLength(0);
    expect(issues[0].reasons).toEqual(expect.arrayContaining(['missing_shares', 'missing_dividend_per_share']));
    expect(issues[0].expectedFormat).toBe('台積電 股息 5 51股');
  });

  it('excludes company trust contributions and matching shares from note audit', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({
        id: 'trust-contribution',
        '收款(轉入)': '錼創信託',
        '付款(轉出)': '富邦銀行',
        '分類': '轉帳',
        '子分類': '一般轉帳',
        '金額': '3000',
        '備註': '',
      }),
      {
        id: 'trust-match',
        '日期': '20260805',
        '時間': '',
        '分類': '投資收入',
        '子分類': '公司配股',
        '收款(轉入)': '錼創信託',
        '付款(轉出)': '',
        '金額': '3000',
        '幣別': 'TWD',
        '商家(公司)': '',
        '專案': '',
        '備註': '',
      } as RawRecord,
    ]);

    expect(trades).toHaveLength(0);
    expect(issues).toHaveLength(0);
  });
});

function makeTrade(
  partial: Partial<StockTrade> & Pick<StockTrade, 'id' | 'date' | 'side' | 'name' | 'shares'>,
): StockTrade {
  return {
    sourceId: partial.id,
    amount: 0,
    sourceAmount: 0,
    account: '股票',
    ownership: 'personal',
    lineNumber: 1,
    note: '',
    ...partial,
  };
}

describe('FIFO lot accuracy (P6.1)', () => {
  it('consumes multiple buy lots FIFO and reports the matched cost', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 200, purchasePrice: 200, amount: 40000, sourceAmount: 40000,
      }),
      makeTrade({
        id: 'b2', date: '20260802', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 260, amount: 26000, sourceAmount: 26000,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 250, costPrice: 212, salePrice: 220, amount: 55000, sourceAmount: 53000,
      }),
    ]);

    expect(result.realizedTrades).toHaveLength(1);
    expect(result.realizedTrades[0]).toMatchObject({
      kind: 'sell',
      shares: 250,
      matchedCost: 53000,
      unmatchedShares: 0,
      saleProceeds: 55000,
      pnl: 2000,
    });
    expect(result.realizedTrades[0].costPrice).toBeCloseTo(212, 10);
    expect(result.realizedPnl).toBe(2000);
    expect(result.positions).toHaveLength(1);
    expect(result.positions[0]).toMatchObject({ shares: 50, totalCost: 13000 });
    expect(result.positions[0].averageCost).toBe(260);
    expect(result.qualityIssues).toEqual([]);
  });

  it('keeps FIFO pnl but flags the note cost when it differs from the matched lots', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 200, purchasePrice: 200, amount: 40000, sourceAmount: 40000,
      }),
      makeTrade({
        id: 'b2', date: '20260802', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 260, amount: 26000, sourceAmount: 26000,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 250, costPrice: 200, salePrice: 220, amount: 55000, sourceAmount: 50000,
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({
      matchedCost: 53000,
      unmatchedShares: 0,
      saleProceeds: 55000,
      pnl: 2000,
    });
    expect(result.qualityIssues).toEqual([
      expect.objectContaining({
        kind: 'cost_price_mismatch',
        expectedCost: 53000,
        noteCost: 50000,
        difference: -3000,
      }),
    ]);
  });

  it('matches the same ticker even when notes mix a Chinese name and a symbol', () => {
    const { trades, issues } = deriveStockData([
      buyRecord({
        id: 'buy-0050-name',
        '日期': '20260801',
        '金額': '42100',
        '備註': '元大台灣50 84.2 500股',
      }),
      sellRecord({
        id: 'sell-0050',
        '日期': '20260810',
        '金額': '42100',
        '備註': '0050 84.2->88 500股',
      }),
      incomeRecord({
        id: 'income-0050',
        '日期': '20260810',
        '金額': '1900',
        '備註': '0050 84.2->88 500股',
      }),
    ]);

    expect(issues).toHaveLength(0);
    const result = buildPortfolio(trades);

    expect(result.positions).toHaveLength(0);
    expect(result.realizedTrades).toHaveLength(1);
    expect(result.realizedTrades[0]).toMatchObject({
      symbol: '0050',
      matchedCost: 42100,
      unmatchedShares: 0,
      saleProceeds: 44000,
      pnl: 1900,
    });
    expect(result.qualityIssues).toEqual([]);
  });

  it('orders same-day trades by time, not by note/record order', () => {
    const buy = buyRecord({
      id: 'same-day-buy',
      '日期': '20260810',
      '時間': '0900',
      '金額': '20000',
      '備註': '鴻海 200 100股',
    });
    const sell = sellRecord({
      id: 'same-day-sell',
      '日期': '20260810',
      '時間': '1300',
      '金額': '20000',
      '備註': '鴻海 200->220 100股',
    });

    const chronological = deriveStockData([
      sell,
      buy,
      incomeRecord({ id: 'same-day-income', '日期': '20260810', '金額': '2000', '備註': '鴻海 200->220 100股' }),
    ]).trades;
    const matched = buildPortfolio(chronological);
    expect(matched.realizedTrades[0]).toMatchObject({ unmatchedShares: 0, pnl: 2000 });
    expect(matched.qualityIssues).toEqual([]);

    const inverted = deriveStockData([
      { ...buy, '時間': '1300' },
      { ...sell, '時間': '0900' },
      incomeRecord({ id: 'same-day-income', '日期': '20260810', '金額': '2000', '備註': '鴻海 200->220 100股' }),
    ]).trades;
    const unmatched = buildPortfolio(inverted);
    expect(unmatched.realizedTrades[0]).toMatchObject({ unmatchedShares: 100, pnl: 0 });
    expect(unmatched.qualityIssues).toEqual([
      expect.objectContaining({ kind: 'unmatched_sell', unmatchedShares: 100 }),
    ]);
  });

  it('keeps the original record order when date and time are equal', () => {
    const buy = makeTrade({
      id: 'tie-buy', date: '20260810', side: 'buy', name: '鴻海', symbol: '2317',
      shares: 100, purchasePrice: 200, amount: 20000, sourceAmount: 20000,
    });
    const sell = makeTrade({
      id: 'tie-sell', date: '20260810', side: 'sell', name: '鴻海', symbol: '2317',
      shares: 100, costPrice: 200, salePrice: 220, amount: 22000, sourceAmount: 20000,
    });

    expect(buildPortfolio([buy, sell]).qualityIssues).toEqual([]);
    expect(buildPortfolio([sell, buy]).qualityIssues).toEqual([
      expect.objectContaining({ kind: 'unmatched_sell', unmatchedShares: 100 }),
    ]);
  });

  it('reports unmatched shares instead of inventing cost for an over-sell', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 200, amount: 20000, sourceAmount: 20000,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 150, costPrice: 200, salePrice: 220, amount: 33000, sourceAmount: 30000,
      }),
    ]);

    expect(result.positions).toHaveLength(0);
    expect(result.realizedTrades[0]).toMatchObject({
      shares: 150,
      matchedCost: 20000,
      unmatchedShares: 50,
      saleProceeds: 22000,
      pnl: 2000,
    });
    expect(result.qualityIssues).toEqual([
      expect.objectContaining({
        kind: 'unmatched_sell',
        tradeId: 's1',
        unmatchedShares: 50,
      }),
    ]);
  });

  it('reports a sell with no buy lot as a data-quality issue', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 100, costPrice: 200, salePrice: 220, amount: 22000, sourceAmount: 20000,
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({
      matchedCost: 0,
      unmatchedShares: 100,
      saleProceeds: 0,
      pnl: 0,
    });
    expect(result.qualityIssues[0]).toMatchObject({
      kind: 'unmatched_sell',
      unmatchedShares: 100,
    });
  });

  it('flags a note cost price that disagrees with the FIFO cost basis', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 100, amount: 10000, sourceAmount: 10000,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 100, costPrice: 90, salePrice: 120, amount: 12000, sourceAmount: 9000,
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({ matchedCost: 10000, pnl: 2000 });
    expect(result.qualityIssues).toEqual([
      expect.objectContaining({
        kind: 'cost_price_mismatch',
        tradeId: 's1',
        expectedCost: 10000,
        noteCost: 9000,
        difference: -1000,
      }),
    ]);
  });

  it('does not let a personal sell consume a shared lot', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'p-buy', date: '20260801', side: 'buy', name: '台積電', symbol: '2330',
        shares: 100, purchasePrice: 1000, amount: 100000, sourceAmount: 100000,
      }),
      makeTrade({
        id: 's-buy', date: '20260801', side: 'buy', name: '台積電', symbol: '2330',
        shares: 100, purchasePrice: 1000, amount: 100000, sourceAmount: 100000,
        account: '共享股票帳戶', ownership: 'shared',
      }),
      makeTrade({
        id: 'p-sell', date: '20260803', side: 'sell', name: '台積電', symbol: '2330',
        shares: 100, costPrice: 1000, salePrice: 1100, amount: 110000, sourceAmount: 100000,
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({
      ownership: 'personal',
      matchedCost: 100000,
      unmatchedShares: 0,
      pnl: 10000,
    });
    expect(result.positions).toHaveLength(1);
    expect(result.positions[0]).toMatchObject({
      ownership: 'shared',
      account: '共享股票帳戶',
      shares: 100,
      totalCost: 100000,
    });
    expect(result.qualityIssues).toEqual([]);
  });

  it('keeps separate lot books per securities account', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'a-buy', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 200, amount: 20000, sourceAmount: 20000,
        account: '股票',
      }),
      makeTrade({
        id: 'b-buy', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 200, amount: 20000, sourceAmount: 20000,
        account: '玉山證券',
      }),
      makeTrade({
        id: 'b-sell', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 100, costPrice: 200, salePrice: 220, amount: 22000, sourceAmount: 20000,
        account: '玉山證券',
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({
      account: '玉山證券',
      matchedCost: 20000,
      unmatchedShares: 0,
    });
    expect(result.positions).toHaveLength(1);
    expect(result.positions[0]).toMatchObject({
      account: '股票',
      shares: 100,
      totalCost: 20000,
    });
    expect(result.qualityIssues).toEqual([]);
  });

  it('falls back to the normalized name when a ticker cannot be resolved', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '未上市甲',
        shares: 100, purchasePrice: 10, amount: 1000, sourceAmount: 1000,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '未上市甲',
        shares: 100, costPrice: 10, salePrice: 12, amount: 1200, sourceAmount: 1000,
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({
      matchedCost: 1000,
      unmatchedShares: 0,
      pnl: 200,
    });
    expect(result.qualityIssues).toEqual([]);
  });
});

describe('FIFO portfolio calculation', () => {
  it('uses floored principal for holding cost (券商成交價金元以下捨去)', () => {
    const trades: StockTrade[] = [
      {
        id: 'b-mega', sourceId: 'b-mega', date: '20260811', side: 'buy', name: '兆豐金', symbol: '2886',
        shares: 98, purchasePrice: 49.95, amount: 4895, sourceAmount: 4895,
        account: '共享股票帳戶', ownership: 'shared', lineNumber: 1, note: '',
      },
    ];

    const result = buildPortfolio(trades);
    expect(result.positions[0].totalCost).toBe(4895);
    expect(result.positions[0].averageCost).toBeCloseTo(4895 / 98, 10);
  });

  it('matches partial sells and computes remaining average cost', () => {
    const trades: StockTrade[] = [
      {
        id: 'b1', sourceId: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 200, purchasePrice: 200, amount: 40000, sourceAmount: 40000,
        account: '股票', ownership: 'personal', lineNumber: 1, note: '',
      },
      {
        id: 'b2', sourceId: 'b2', date: '20260802', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 260, amount: 26000, sourceAmount: 26000,
        account: '股票', ownership: 'personal', lineNumber: 1, note: '',
      },
      {
        id: 's1', sourceId: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 150, costPrice: 200, salePrice: 220, amount: 33000, sourceAmount: 33000,
        account: '股票', ownership: 'personal', lineNumber: 1, note: '',
      },
    ];

    const result = buildPortfolio(trades, {
      '2317': { symbol: '2317', date: '20260810', close: 250 },
    });

    expect(result.realizedPnl).toBe(3000);
    expect(result.positions).toHaveLength(1);
    expect(result.positions[0].shares).toBe(150);
    expect(result.positions[0].averageCost).toBe(240);
    expect(result.positions[0].marketValue).toBe(37500);
    expect(result.positions[0].unrealizedPnl).toBe(1500);
  });

  it('separates personal and shared holdings with the same name', () => {
    const trades: StockTrade[] = [
      {
        id: 'p', sourceId: 'p', date: '20260801', side: 'buy', name: '台積電', symbol: '2330',
        shares: 10, purchasePrice: 1000, amount: 10000, sourceAmount: 10000,
        account: '股票', ownership: 'personal', lineNumber: 1, note: '',
      },
      {
        id: 's', sourceId: 's', date: '20260801', side: 'buy', name: '台積電', symbol: '2330',
        shares: 3, purchasePrice: 1000, amount: 3000, sourceAmount: 3000,
        account: '共享股票帳戶', ownership: 'shared', lineNumber: 1, note: '',
      },
    ];

    const result = buildPortfolio(trades);

    expect(result.positions).toHaveLength(2);
    expect(result.positions.map(position => position.ownership).sort()).toEqual(['personal', 'shared']);
  });

  it('builds daily change, allocation, and concentration insights', () => {
    const portfolio = buildPortfolio([
      {
        id: 'b1', sourceId: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 300, purchasePrice: 200, amount: 60000, sourceAmount: 60000,
        account: '股票', ownership: 'personal', lineNumber: 1, note: '',
      },
      {
        id: 'b2', sourceId: 'b2', date: '20260801', side: 'buy', name: '台積電', symbol: '2330',
        shares: 10, purchasePrice: 1000, amount: 10000, sourceAmount: 10000,
        account: '股票', ownership: 'personal', lineNumber: 1, note: '',
      },
    ], {
      '2317': { symbol: '2317', date: '20260810', close: 210 },
      '2330': { symbol: '2330', date: '20260810', close: 1000 },
    });

    const insights = buildPortfolioInsights(
      portfolio.positions,
      portfolio.realizedTrades,
      {
        '2317': { symbol: '2317', date: '20260809', close: 200 },
        '2330': { symbol: '2330', date: '20260809', close: 1010 },
      },
    );

    expect(insights.totalMarketValue).toBe(73000);
    expect(insights.dayPnl).toBe(2900);
    expect(insights.dayAdvances).toBe(1);
    expect(insights.dayDeclines).toBe(1);
    expect(insights.allocation[0]).toMatchObject({ name: '鴻海 2317' });
    expect(insights.top1Weight).toBeCloseTo(86.3, 1);
    expect(insights.concentrationStatus).toBe('high');
  });

  it('adds cash dividends into realized pnl', () => {
    const result = buildPortfolio(
      [{
        id: 'b1', sourceId: 'b1', date: '20260101', side: 'buy', name: '台積電', symbol: '2330',
        shares: 51, purchasePrice: 1000, amount: 51000, sourceAmount: 51000,
        account: '共享股票帳戶', ownership: 'shared', lineNumber: 1, note: '',
      }],
      {},
      [{
        id: 'd1', sourceId: 'd1', date: '20260109', name: '台積電', symbol: '2330',
        shares: 51, dividendPerShare: 5, amount: 255, expectedAmount: 255,
        account: '共享樂天帳戶', ownership: 'shared', lineNumber: 1, note: '台積電 股息 5 51股',
        project: '投資股票',
      }],
    );

    expect(result.realizedTrades).toHaveLength(1);
    expect(result.realizedTrades[0]).toMatchObject({
      kind: 'dividend',
      pnl: 255,
      dividendPerShare: 5,
    });
    expect(result.realizedPnl).toBe(255);
  });
});

describe('corporate actions and trade fees (P6.6)', () => {
  it('creates a zero-cost lot from a parsed 公司配股 record', () => {
    const { trades, issues } = deriveStockData([{
      id: 'grant-1',
      '日期': '20260701',
      '時間': '',
      '分類': '投資收入',
      '子分類': '公司配股',
      '收款(轉入)': '股票',
      '付款(轉出)': '',
      '金額': '0',
      '幣別': 'TWD',
      '商家(公司)': '',
      '專案': '',
      '備註': '鴻海 配股 100股',
    } as RawRecord]);

    expect(issues).toHaveLength(0);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({
      side: 'buy',
      name: '鴻海',
      symbol: '2317',
      shares: 100,
      purchasePrice: 0,
      corporateAction: true,
    });

    const portfolio = buildPortfolio(trades);
    expect(portfolio.positions[0]).toMatchObject({ shares: 100, totalCost: 0 });
    expect(portfolio.qualityIssues).toEqual([]);
    expect(portfolio.corporateActions).toEqual([
      expect.objectContaining({ name: '鴻海', shares: 100 }),
    ]);
  });

  it('flags 減資／分割 notes instead of booking them as zero-cost grants', () => {
    const actionRecord = (id: string, note: string): RawRecord => ({
      id,
      '日期': '20260701',
      '時間': '',
      '分類': '投資收入',
      '子分類': '公司配股',
      '收款(轉入)': '股票',
      '付款(轉出)': '',
      '金額': '0',
      '幣別': 'TWD',
      '商家(公司)': '',
      '專案': '',
      '備註': note,
    } as RawRecord);

    const { trades, issues } = deriveStockData([
      actionRecord('reduction', '鴻海 減資 100股'),
      actionRecord('split', '鴻海 分割 100股'),
    ]);

    expect(trades).toHaveLength(0);
    expect(issues.map(issue => issue.reasons)).toEqual([
      ['unsupported_corporate_action'],
      ['unsupported_corporate_action'],
    ]);
  });

  it('keeps a 公司配股 without a parseable note in the repair queue', () => {
    const { trades, issues } = deriveStockData([{
      id: 'grant-bad',
      '日期': '20260701',
      '時間': '',
      '分類': '投資收入',
      '子分類': '公司配股',
      '收款(轉入)': '股票',
      '付款(轉出)': '',
      '金額': '0',
      '幣別': 'TWD',
      '商家(公司)': '',
      '專案': '',
      '備註': '公司配股',
    } as RawRecord]);

    expect(trades).toHaveLength(0);
    expect(issues).toHaveLength(1);
    expect(issues[0].reasons).toContain('corporate_action');
  });

  it('keeps a dividend whose credited cash differs from shares × DPS', () => {
    // 2000 × 5.8 = 11600, 入帳 11355（二代健保等扣繳）
    const { dividends, issues } = deriveStockData([{
      id: 'div-withhold',
      '日期': '20250731',
      '時間': '',
      '分類': '投資收入',
      '子分類': '股息',
      '收款(轉入)': '大戶 DAWHO',
      '付款(轉出)': '',
      '金額': '11355',
      '幣別': 'TWD',
      '商家(公司)': '',
      '專案': '投資股票',
      '備註': '鴻海 股息 5.8 2000股',
    } as RawRecord]);

    expect(issues).toHaveLength(0);
    expect(dividends[0]).toMatchObject({
      amount: 11355,
      expectedAmount: 11600,
    });
  });

  it('flags a dividend note that disagrees with the credited cash by a wide margin', () => {
    const result = buildPortfolio([], {}, [{
      id: 'd1', sourceId: 'd1', date: '20260109', name: '台積電', symbol: '2330',
      shares: 51, dividendPerShare: 5, amount: 500, expectedAmount: 255,
      account: '共享樂天帳戶', ownership: 'shared', lineNumber: 1, note: '',
      project: '投資股票',
    }]);

    expect(result.realizedTrades[0]).toMatchObject({
      kind: 'dividend',
      pnl: 500,
      expectedAmount: 255,
    });
    expect(result.qualityIssues).toEqual([
      expect.objectContaining({
        kind: 'dividend_amount_mismatch',
        expectedCost: 500,
        noteCost: 255,
      }),
    ]);
  });

  it('attaches a same-day 手續費 record to the trade with the same note', () => {
    const { trades, fees, issues } = deriveStockData([
      buyRecord({ id: 'buy-fee', '金額': '25000', '備註': '鴻海 250 100股' }),
      feeRecord({ id: 'fee-1', '金額': '20', '備註': '鴻海 250 100股' }),
    ]);

    expect(issues).toHaveLength(0);
    expect(trades[0].fee).toBe(20);
    expect(fees).toEqual([
      expect.objectContaining({ amount: 20, matchedTradeIds: ['buy-fee:1'] }),
    ]);

    const portfolio = buildPortfolio(trades);
    expect(portfolio.positions[0].totalCost).toBe(25020);
  });

  it('matches fee notes after whitespace normalization and splits them by amount', () => {
    const { trades, fees } = deriveStockData([
      buyRecord({
        id: 'buy-multi-fee',
        '金額': '35000',
        '備註': '鴻海 250 100股  n 台積電 1000 10股',
      }),
      feeRecord({
        id: 'fee-multi',
        '金額': '30',
        '備註': '鴻海 250 100股 n 台積電 1000 10股',
      }),
    ]);

    expect(fees[0].matchedTradeIds).toHaveLength(2);
    expect(trades.reduce((sum, trade) => sum + (trade.fee || 0), 0)).toBe(30);
    expect(trades.find(trade => trade.symbol === '2317')?.fee).toBe(21);
    expect(trades.find(trade => trade.symbol === '2330')?.fee).toBe(9);
  });

  it('matches a one-line fee note to a unique multi-symbol trade', () => {
    const { trades, fees } = deriveStockData([
      buyRecord({
        id: 'buy-pair',
        '金額': '40000',
        '備註': '鴻海 250 100股 n 台積電 1500 10股',
      }),
      feeRecord({
        id: 'fee-single',
        '金額': '20',
        '備註': '台積電 1500 10股',
      }),
    ]);

    expect(fees[0].matchedTradeIds).toEqual(['buy-pair:2']);
    expect(trades.find(trade => trade.symbol === '2330')?.fee).toBe(20);
    expect(trades.find(trade => trade.symbol === '2317')?.fee).toBeUndefined();
  });

  it('matches a fee only to the trade owned by its paying account', () => {
    const { trades, fees } = deriveStockData([
      buyRecord({
        id: 'buy-personal',
        '收款(轉入)': '股票',
        '付款(轉出)': '大戶 DAWHO',
        '金額': '50000',
        '備註': '台積電 500 100股',
      }),
      buyRecord({
        id: 'buy-shared',
        '收款(轉入)': '共享股票帳戶',
        '付款(轉出)': '共享樂天帳戶',
        '金額': '50000',
        '備註': '台積電 500 100股',
      }),
      feeRecord({
        id: 'fee-shared',
        '付款(轉出)': '共享樂天帳戶',
        '金額': '20',
        '備註': '台積電 500 100股',
      }),
    ]);

    expect(fees[0].matchedTradeIds).toEqual(['buy-shared:1']);
    expect(trades.find(trade => trade.id === 'buy-shared:1')?.fee).toBe(20);
    expect(trades.find(trade => trade.id === 'buy-personal:1')?.fee).toBeUndefined();
  });

  it('leaves a fee unmatched when the same note spans two securities accounts', () => {
    const { trades, fees } = deriveStockData([
      buyRecord({
        id: 'buy-a',
        '收款(轉入)': '股票',
        '金額': '50000',
        '備註': '台積電 500 100股',
      }),
      buyRecord({
        id: 'buy-b',
        '收款(轉入)': '元大股票',
        '金額': '50000',
        '備註': '台積電 500 100股',
      }),
      feeRecord({ id: 'fee-ambiguous-account', '金額': '20', '備註': '台積電 500 100股' }),
    ]);

    expect(fees[0].matchedTradeIds).toEqual([]);
    expect(trades.every(trade => trade.fee === undefined)).toBe(true);
  });

  it('keeps same-day cash reconciliation inside each ownership', () => {
    const { trades, fees } = deriveStockData([
      buyRecord({ id: 'buy-base', '日期': '20260801', '金額': '25000', '備註': '鴻海 250 100股' }),
      sellRecord({
        id: 'sell-personal',
        '日期': '20260810',
        '收款(轉入)': '大戶 DAWHO',
        '付款(轉出)': '股票',
        '金額': '25000',
        '備註': '鴻海 250->250 100股',
      }),
      sellRecord({
        id: 'sell-shared',
        '日期': '20260810',
        '收款(轉入)': '共享樂天帳戶',
        '付款(轉出)': '共享股票帳戶',
        '金額': '25000',
        '備註': '鴻海 250->250 100股',
      }),
      feeRecord({
        id: 'fee-shared-sell',
        '日期': '20260810',
        '付款(轉出)': '共享樂天帳戶',
        '金額': '30',
        '備註': '鴻海 250->250 100股',
      }),
    ]);

    const personal = trades.find(trade => trade.id === 'sell-personal:1');
    const shared = trades.find(trade => trade.id === 'sell-shared:1');
    expect(fees[0].matchedTradeIds).toEqual(['sell-shared:1']);
    expect(personal?.fee).toBeUndefined();
    expect(personal?.cashDifference).toBe(0);
    expect(shared).toMatchObject({ fee: 30, cashDifference: 0 });
  });

  it('leaves an ambiguous one-line fee note unmatched instead of guessing', () => {    const { fees } = deriveStockData([
      buyRecord({
        id: 'buy-pair-a',
        '金額': '40000',
        '備註': '鴻海 250 100股 n 台積電 1500 10股',
      }),
      buyRecord({
        id: 'buy-pair-b',
        '時間': '1000',
        '金額': '40000',
        '備註': '鴻海 250 100股 n 台積電 1500 10股',
      }),
      feeRecord({
        id: 'fee-ambiguous',
        '金額': '20',
        '備註': '台積電 1500 10股',
      }),
    ]);

    expect(fees[0].matchedTradeIds).toEqual([]);
  });

  it('keeps an unmatched fee visible instead of dropping it', () => {
    const { fees } = deriveStockData([feeRecord({ '備註': '' })]);

    expect(fees).toHaveLength(1);
    expect(fees[0].matchedTradeIds).toEqual([]);
  });

  it('matches a 張 fee note to a 股 trade note with the same quantity', () => {
    const { trades, fees } = deriveStockData([
      buyRecord({ id: 'buy-lot', '金額': '250000', '備註': '鴻海 250 1張' }),
      feeRecord({ id: 'fee-lot', '金額': '20', '備註': '鴻海 250 1000股' }),
    ]);

    expect(trades[0]).toMatchObject({ shares: 1000, fee: 20 });
    expect(fees[0].matchedTradeIds).toEqual(['buy-lot:1']);
  });

  it('deducts a sell fee from realized proceeds', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 200, amount: 20000, sourceAmount: 20000,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 100, costPrice: 200, salePrice: 220, amount: 22000, sourceAmount: 20000,
        fee: 30,
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({
      saleProceeds: 21970,
      pnl: 1970,
      fee: 30,
    });
    expect(result.totalFees).toBe(30);
  });

  it('only charges the matched share portion of a partially unmatched sell', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 200, amount: 20000, sourceAmount: 20000,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 150, costPrice: 200, salePrice: 220, amount: 33000, sourceAmount: 30000,
        fee: 30,
      }),
    ]);

    expect(result.realizedTrades[0]).toMatchObject({
      unmatchedShares: 50,
      saleProceeds: 21980,
      pnl: 1980,
      fee: 20,
    });
  });

  it('keeps only the unsold portion of a buy fee in the held position', () => {
    const result = buildPortfolio([
      makeTrade({
        id: 'b1', date: '20260801', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 200, amount: 20000, sourceAmount: 20000, fee: 30,
      }),
      makeTrade({
        id: 'b2', date: '20260802', side: 'buy', name: '鴻海', symbol: '2317',
        shares: 100, purchasePrice: 220, amount: 22000, sourceAmount: 22000, fee: 40,
      }),
      makeTrade({
        id: 's1', date: '20260803', side: 'sell', name: '鴻海', symbol: '2317',
        shares: 50, costPrice: 200, salePrice: 220, amount: 11000, sourceAmount: 10000,
      }),
    ]);

    // 第一批賣掉一半：30 → 15；第二批 40 仍在成本內。
    expect(result.positions[0]).toMatchObject({
      shares: 150,
      totalCost: 10015 + 22040,
      heldBuyFees: 55,
    });
  });
});

const incomeRecord = (overrides: Partial<RawRecord> = {}): RawRecord => ({
  id: 'income-1',
  '日期': '20260810',
  '時間': '',
  '分類': '投資收入',
  '子分類': '股票',
  '收款(轉入)': '大戶 DAWHO',
  '付款(轉出)': '',
  '金額': '500',
  '幣別': 'TWD',
  '商家(公司)': '',
  '專案': '',
  '備註': '鴻海 250->255 100股',
  ...overrides,
} as RawRecord);

const stockExpenseRecord = (overrides: Partial<RawRecord> = {}): RawRecord => ({
  id: 'stock-expense-1',
  '日期': '20260810',
  '時間': '',
  '分類': '理財投資',
  '子分類': '股票',
  '收款(轉入)': '',
  '付款(轉出)': '大戶 DAWHO',
  '金額': '1000',
  '幣別': 'TWD',
  '商家(公司)': '',
  '專案': '',
  '備註': '鴻海 250->240 100股',
  ...overrides,
} as RawRecord);

describe('sell cash reconciliation', () => {
  const buy = buyRecord({ id: 'buy-base', '日期': '20260801', '金額': '25000', '備註': '鴻海 250 100股' });
  const sell = sellRecord({ id: 'sell-base', '金額': '25000', '備註': '鴻海 250->255 100股' });

  it('matches note proceeds when the gain is booked as 投資收入/股票', () => {
    const { trades } = deriveStockData([buy, sell, incomeRecord()]);
    const sellTrade = trades.find(trade => trade.side === 'sell');

    expect(sellTrade).toMatchObject({ cashProceeds: 25500, cashDifference: 0 });
    expect(buildPortfolio(trades).qualityIssues).toEqual([]);
  });

  it('nets a matched fee from both the note and the actual cash', () => {
    const { trades } = deriveStockData([
      buy,
      sell,
      incomeRecord(),
      feeRecord({ id: 'sell-fee', '日期': '20260810', '金額': '30', '備註': '鴻海 250->255 100股' }),
    ]);

    expect(trades.find(trade => trade.side === 'sell')).toMatchObject({
      cashProceeds: 25470,
      cashDifference: 0,
    });
  });

  it('does not flag a loss booked as 理財投資/股票', () => {
    const { trades, fees, capitalLosses } = deriveStockData([
      buy,
      sellRecord({ id: 'loss-sell', '金額': '25000', '備註': '鴻海 250->240 100股' }),
      stockExpenseRecord(),
    ]);
    const sellTrade = trades.find(trade => trade.side === 'sell');

    expect(sellTrade).toMatchObject({ cashProceeds: 24000, cashDifference: 0 });
    expect(buildPortfolio(trades).qualityIssues).toEqual([]);
    expect(fees).toEqual([]);
    expect(capitalLosses).toEqual([
      expect.objectContaining({ amount: 1000, matchedTradeIds: ['loss-sell:1'] }),
    ]);
  });

  it('keeps a note-only investment expense visible when no sell matches it', () => {
    const { fees } = deriveStockData([
      stockExpenseRecord({
        id: 'orphan-expense',
        '金額': '250',
        '備註': '鴻海 250->240 100股',
      }),
    ]);

    expect(fees).toEqual([
      expect.objectContaining({ amount: 250, matchedTradeIds: [] }),
    ]);
  });

  it('treats a 理財投資/股票 row that matches note proceeds as a fee/tax', () => {
    const { trades, fees } = deriveStockData([
      buy,
      sell,
      incomeRecord(),
      stockExpenseRecord({ id: 'tax', '金額': '100', '備註': '鴻海 250->255 100股' }),
    ]);
    const sellTrade = trades.find(trade => trade.side === 'sell');

    expect(sellTrade).toMatchObject({ fee: 100, cashProceeds: 25400, cashDifference: 0 });
    expect(fees).toEqual([
      expect.objectContaining({ amount: 100, matchedTradeIds: ['sell-base:1'] }),
    ]);
    expect(buildPortfolio(trades).realizedTrades[0].pnl).toBe(400);
  });

  it('keeps a no-note 理財投資/股票 row visible as an unmatched fee', () => {
    const { fees } = deriveStockData([
      stockExpenseRecord({ id: 'no-note-expense', '金額': '64', '備註': '' }),
    ]);

    expect(fees).toEqual([
      expect.objectContaining({ amount: 64, matchedTradeIds: [] }),
    ]);
  });

  it('reports a quality issue when the booked cash disagrees with the note', () => {
    const { trades } = deriveStockData([buy, sell]);
    const portfolio = buildPortfolio(trades);
    const issue = portfolio.qualityIssues.find(item => item.kind === 'sale_proceeds_mismatch');

    expect(issue).toMatchObject({
      expectedCost: 25000,
      noteCost: 25500,
      difference: 500,
    });
  });

  it('splits multi-line cash by each line’s note proceeds', () => {
    const { trades } = deriveStockData([
      buy,
      buyRecord({ id: 'buy-2330', '金額': '10000', '備註': '台積電 1000 10股' }),
      sellRecord({
        id: 'sell-both',
        '金額': '35000',
        '備註': '鴻海 250->255 100股 n 台積電 1000->1010 10股',
      }),
      incomeRecord({
        id: 'income-both',
        '金額': '600',
        '備註': '鴻海 250->255 100股 n 台積電 1000->1010 10股',
      }),
    ]);
    const sells = trades.filter(trade => trade.side === 'sell');

    expect(sells.map(trade => trade.cashDifference)).toEqual([0, 0]);
  });
});

