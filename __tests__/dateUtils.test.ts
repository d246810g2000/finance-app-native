import { formatYmdDate } from '../utils/dateUtils';

describe('formatYmdDate', () => {
  it('formats a local Date as YYYY/MM/DD with zero padding', () => {
    expect(formatYmdDate(new Date(2024, 2, 5))).toBe('2024/03/05');
    expect(formatYmdDate(new Date(2024, 11, 31))).toBe('2024/12/31');
  });

  it('keeps four-digit years', () => {
    expect(formatYmdDate(new Date(1999, 0, 1))).toBe('1999/01/01');
  });
});
