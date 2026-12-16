import {
  formatCompactAmount,
  formatYearMonthShort,
} from '../../utils/format';
import {
  describePeriodReturnEstimate,
  formatDate,
  formatMoney,
  formatPercent,
  formatQuotePrice,
  pnlColor,
} from './investmentFormat';

describe('chart label helpers', () => {
  it('compacts amounts for chart axes', () => {
    expect(formatCompactAmount(999)).toBe('999');
    expect(formatCompactAmount(1234)).toBe('1.2k');
    expect(formatCompactAmount(12345)).toBe('12k');
    expect(formatCompactAmount(1234567)).toBe('1.2M');
  });

  it('shortens month keys', () => {
    expect(formatYearMonthShort('2024-03')).toBe('24.03');
    expect(formatYearMonthShort('2024-11')).toBe('24.11');
    expect(formatYearMonthShort('bad')).toBe('bad');
  });
});

describe('investment format helpers', () => {
  it('formats money with optional sign', () => {
    expect(formatMoney(1234.4)).toBe('$1,234');
    expect(formatMoney(-1234.4)).toBe('-$1,234');
    expect(formatMoney(1234, true)).toBe('+$1,234');
    expect(formatMoney(-1234, true)).toBe('-$1,234');
  });

  it('formats percentages with two decimals', () => {
    expect(formatPercent(12.345)).toBe('12.35%');
    expect(formatPercent(12.345, true)).toBe('+12.35%');
    expect(formatPercent(-3.5, true)).toBe('-3.50%');
  });

  it('formats compact dates', () => {
    expect(formatDate('20240305')).toBe('2024/03/05');
    expect(formatDate('2024-03-05')).toBe('2024-03-05');
  });

  it('formats quote prices by magnitude', () => {
    expect(formatQuotePrice(undefined)).toBe('—');
    expect(formatQuotePrice(1234.5)).toBe('1,235');
    expect(formatQuotePrice(123.45)).toBe('123.5');
    expect(formatQuotePrice(12.345)).toBe('12.35');
    expect(formatQuotePrice(1.2345)).toBe('1.234');
  });

  it('uses Taiwan convention for P&L colors', () => {
    const colors = { red: '#FF0000', green: '#00FF00' } as Parameters<typeof pnlColor>[1];
    expect(pnlColor(10, colors)).toBe('#FF0000');
    expect(pnlColor(0, colors)).toBe('#FF0000');
    expect(pnlColor(-10, colors)).toBe('#00FF00');
  });
});

describe('describePeriodReturnEstimate', () => {
  const base = {
    estimateReasons: [] as ('missing_start_price' | 'missing_end_price' | 'quality_issues')[],
    unpricedStartCount: 0,
    unpricedEndCount: 0,
    qualityIssueCount: 0,
  };

  it('returns null for a complete period', () => {
    expect(describePeriodReturnEstimate(base)).toBeNull();
  });

  it('names the missing boundary quotes', () => {
    expect(describePeriodReturnEstimate({
      ...base,
      estimateReasons: ['missing_end_price'],
      unpricedEndCount: 2,
    })).toBe('缺 2 檔收盤價');
  });

  it('uses the larger boundary count instead of double counting', () => {
    expect(describePeriodReturnEstimate({
      ...base,
      estimateReasons: ['missing_start_price', 'missing_end_price'],
      unpricedStartCount: 1,
      unpricedEndCount: 3,
    })).toBe('缺 3 檔收盤價');
  });

  it('combines missing quotes with in-period pairing issues', () => {
    expect(describePeriodReturnEstimate({
      ...base,
      estimateReasons: ['missing_end_price', 'quality_issues'],
      unpricedEndCount: 1,
      qualityIssueCount: 2,
    })).toBe('缺 1 檔收盤價、2 筆配對未完成');
  });
});
