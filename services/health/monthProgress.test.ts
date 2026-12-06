import {
  alignedElapsedWindow,
  comparisonElapsedDays,
  monthAnalysisWindow,
  monthProgress,
} from './monthProgress';

describe('monthProgress', () => {
  it('marks months before asOf as future', () => {
    const asOf = new Date(2026, 11, 7, 10, 0, 0); // 2026-12-07
    const jan2027 = monthProgress(new Date(2027, 0, 1), asOf);
    expect(jan2027.state).toBe('future');
    expect(jan2027.elapsed).toBe(0);
    expect(jan2027.total).toBe(31);
  });

  it('marks in-progress months as open with calendar day elapsed', () => {
    const asOf = new Date(2026, 11, 7, 15, 30, 0);
    const progress = monthProgress(new Date(2026, 11, 1), asOf);
    expect(progress.state).toBe('open');
    expect(progress.elapsed).toBe(7);
    expect(progress.total).toBe(31);
  });

  it('keeps the last calendar day open until monthEnd passes', () => {
    const morning = new Date(2026, 11, 31, 9, 0, 0);
    const progress = monthProgress(new Date(2026, 11, 1), morning);
    expect(progress.state).toBe('open');
    expect(progress.elapsed).toBe(31);
    expect(progress.total).toBe(31);
  });

  it('closes only after monthEnd', () => {
    const after = new Date(2027, 0, 1, 0, 0, 1);
    const progress = monthProgress(new Date(2026, 11, 1), after);
    expect(progress.state).toBe('closed');
    expect(progress.elapsed).toBe(31);
  });

  it('treats historical target months as closed even when asOf is mid-month', () => {
    const asOf = new Date(2026, 11, 7);
    const nov = monthProgress(new Date(2026, 10, 1), asOf);
    expect(nov.state).toBe('closed');
    expect(nov.elapsed).toBe(30);
  });
});

describe('monthAnalysisWindow', () => {
  it('returns null for future months', () => {
    expect(monthAnalysisWindow(new Date(2027, 0, 1), new Date(2026, 11, 7))).toBeNull();
  });

  it('uses asOf end-of-day for open months', () => {
    const asOf = new Date(2026, 11, 7, 10, 0, 0);
    const window = monthAnalysisWindow(new Date(2026, 11, 1), asOf);
    expect(window).not.toBeNull();
    expect(window!.start.getDate()).toBe(1);
    expect(window!.end.getDate()).toBe(7);
    expect(window!.end.getHours()).toBe(23);
    expect(window!.progress.state).toBe('open');
  });

  it('uses full month for closed targets', () => {
    const asOf = new Date(2026, 11, 7);
    const window = monthAnalysisWindow(new Date(2026, 10, 1), asOf);
    expect(window).not.toBeNull();
    expect(window!.progress.state).toBe('closed');
    expect(window!.end.getDate()).toBe(30);
    expect(window!.end.getMonth()).toBe(10);
  });
});

describe('alignedElapsedWindow / comparisonElapsedDays', () => {
  it('aligns compare months to the same elapsed day count for open targets', () => {
    const open = monthProgress(new Date(2026, 11, 1), new Date(2026, 11, 7));
    const days = comparisonElapsedDays(open, new Date(2026, 10, 1));
    expect(days).toBe(7);
    const window = alignedElapsedWindow(new Date(2026, 10, 1), days);
    expect(window.start.getDate()).toBe(1);
    expect(window.end.getDate()).toBe(7);
    expect(window.end.getMonth()).toBe(10);
  });

  it('uses full compare-month length when target is closed', () => {
    const closed = monthProgress(new Date(2026, 10, 1), new Date(2026, 11, 7));
    const compare = new Date(2026, 9, 1); // October
    const days = comparisonElapsedDays(closed, compare);
    expect(days).toBe(31);
    const window = alignedElapsedWindow(compare, days);
    expect(window.end.getDate()).toBe(31);
    expect(window.end.getMonth()).toBe(9);
  });

  it('does not use wall-clock day-of-month for closed historical compares', () => {
    // Viewing November while today is Dec 7 must NOT limit October to days 1–7
    const closedNov = monthProgress(new Date(2026, 10, 1), new Date(2026, 11, 7));
    const octDays = comparisonElapsedDays(closedNov, new Date(2026, 9, 1));
    expect(octDays).toBe(31);
    expect(octDays).not.toBe(7);
  });

  it('caps elapsed to the shorter compare month (e.g. Feb)', () => {
    const window = alignedElapsedWindow(new Date(2026, 1, 1), 31);
    expect(window.end.getDate()).toBe(28);
  });
});
