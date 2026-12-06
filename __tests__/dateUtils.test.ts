import { formatYmdDate, shiftMonth } from '../utils/dateUtils';

describe('formatYmdDate', () => {
  it('formats a local Date as YYYY/MM/DD with zero padding', () => {
    expect(formatYmdDate(new Date(2024, 2, 5))).toBe('2024/03/05');
    expect(formatYmdDate(new Date(2024, 11, 31))).toBe('2024/12/31');
  });

  it('keeps four-digit years', () => {
    expect(formatYmdDate(new Date(1999, 0, 1))).toBe('1999/01/01');
  });
});

describe('shiftMonth', () => {
  it('lands on the first day of the target month', () => {
    expect(shiftMonth(new Date(2024, 0, 31), 1)).toEqual(new Date(2024, 1, 1));
    expect(shiftMonth(new Date(2024, 2, 15), -1)).toEqual(new Date(2024, 1, 1));
  });
});
