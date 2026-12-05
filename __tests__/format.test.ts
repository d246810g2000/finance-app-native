import {
  formatDecimal,
  formatInteger,
  formatMoney,
  formatNumber,
  formatPercent,
  formatSignedMoney,
} from '../utils/format';

describe('format helpers', () => {
  it('formats integers with thousand separators', () => {
    expect(formatInteger(1234567)).toBe('1,234,567');
    expect(formatInteger(1234.6)).toBe('1,235');
    expect(formatInteger(-1234.6)).toBe('-1,235');
  });

  it('keeps up to two decimals for amount display', () => {
    expect(formatNumber(1234)).toBe('1,234');
    expect(formatNumber(1234.5)).toBe('1,234.5');
    expect(formatNumber(1234.567)).toBe('1,234.57');
    expect(formatNumber(0)).toBe('0');
  });

  it('keeps up to three decimals for quantities', () => {
    expect(formatDecimal(1234.5678)).toBe('1,234.568');
    expect(formatDecimal(5)).toBe('5');
  });

  it('formats money with sign', () => {
    expect(formatMoney(1234.4)).toBe('$1,234');
    expect(formatMoney(-1234.4)).toBe('-$1,234');
    expect(formatSignedMoney(1234)).toBe('+$1,234');
    expect(formatSignedMoney(-1234)).toBe('-$1,234');
    expect(formatSignedMoney(0)).toBe('$0');
  });

  it('formats percentages', () => {
    expect(formatPercent(0.1234)).toBe('12.3%');
    expect(formatPercent(1, 0)).toBe('100%');
  });

  it('returns a placeholder for non-finite input', () => {
    expect(formatInteger(Number.NaN)).toBe('—');
    expect(formatNumber(Number.POSITIVE_INFINITY)).toBe('—');
    expect(formatDecimal(Number.NaN)).toBe('—');
    expect(formatPercent(Number.NaN)).toBe('—');
  });
});
