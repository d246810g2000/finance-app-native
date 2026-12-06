import {
  formatCompactAmount,
  formatYearMonthShort,
} from '../utils/format';
import {
  formatDate,
  formatMoney,
  formatPercent,
  formatQuotePrice,
  pnlColor,
} from '../features/investment/investmentFormat';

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
