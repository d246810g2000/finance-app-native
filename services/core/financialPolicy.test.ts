import {
  convertAmountToTwd,
  resolveExchangeRate,
  resolveExpenseSplitFactor,
  splitFactor,
} from './financialPolicy';

describe('financialPolicy facade', () => {
  it('exposes the same FX and split rules as the underlying modules', () => {
    expect(resolveExchangeRate('TWD').known).toBe(true);
    expect(convertAmountToTwd(10, 'XYZ')).toBe(0);
    expect(splitFactor('共同開銷', ['共同開銷'])).toBe(0.5);
    expect(resolveExpenseSplitFactor('投資股票', '共享股票帳戶', {
      splitProjects: [],
    })).toBe(0.5);
  });
});
