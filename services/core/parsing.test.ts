import {
  convertAmountToTwd,
  describeAmountConversion,
  getExchangeRate,
  isKnownCurrency,
  resolveExchangeRate,
} from './parsing';

describe('exchange rate policy', () => {
  it('treats TWD and blank as rate 1', () => {
    expect(resolveExchangeRate('TWD')).toEqual({ currency: 'TWD', rate: 1, known: true });
    expect(resolveExchangeRate('')).toEqual({ currency: 'TWD', rate: 1, known: true });
    expect(resolveExchangeRate(undefined)).toEqual({ currency: 'TWD', rate: 1, known: true });
    expect(convertAmountToTwd(100, 'TWD')).toBe(100);
    expect(convertAmountToTwd(100, '')).toBe(100);
  });

  it('uses table rate for known foreign currencies including JPY/EUR', () => {
    const usd = resolveExchangeRate('USD');
    expect(usd.known).toBe(true);
    expect(usd.rate).toBeGreaterThan(1);
    expect(convertAmountToTwd(10, 'USD')).toBe(10 * usd.rate);
    expect(getExchangeRate('USD')).toBe(usd.rate);
    expect(isKnownCurrency('JPY')).toBe(true);
    expect(isKnownCurrency('EUR')).toBe(true);
    expect(convertAmountToTwd(1000, 'JPY')).toBeGreaterThan(0);
  });

  it('does not silently treat unknown currencies as 1:1', () => {
    expect(resolveExchangeRate('XYZ')).toEqual({ currency: 'XYZ', rate: 0, known: false });
    expect(isKnownCurrency('XYZ')).toBe(false);
    expect(convertAmountToTwd(999, 'XYZ')).toBe(0);
    expect(getExchangeRate('XYZ')).toBe(0);
    const described = describeAmountConversion(999, 'XYZ');
    expect(described.known).toBe(false);
    expect(described.original).toBe(999);
    expect(described.displayHint).toContain('無匯率');
    expect(described.displayHint).toContain('999');
  });
});
