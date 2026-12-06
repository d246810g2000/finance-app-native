/**
 * 健檢／洞察用的月份進行狀態與比較窗。
 * open 月用同經過天數比較；closed 用整月；future 不產比較洞察。
 */
import { monthEnd, monthStart } from './financialHealthHelpers';

export type MonthState = 'future' | 'open' | 'closed';

export type MonthProgress = {
  /** open＝asOf 日號；closed＝當月天數；future＝0 */
  elapsed: number;
  total: number;
  state: MonthState;
};

export function daysInMonth(month: Date): number {
  return new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
}

export function endOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

export function monthProgress(targetMonth: Date, asOf: Date): MonthProgress {
  const total = daysInMonth(targetMonth);
  const now = asOf.getTime();
  const startMs = monthStart(targetMonth).getTime();
  const endMs = monthEnd(targetMonth).getTime();

  if (now < startMs) {
    return { elapsed: 0, total, state: 'future' };
  }
  if (now > endMs) {
    return { elapsed: total, total, state: 'closed' };
  }
  // 含月底當日、尚未過 monthEnd：仍為進行中
  const elapsed = Math.min(total, Math.max(1, asOf.getDate()));
  return { elapsed, total, state: 'open' };
}

/**
 * 目標月分析窗。future 回傳 null（呼叫端應跳過比較類洞察）。
 * open → [月初, asOf 日末]；closed → 整月。
 */
export function monthAnalysisWindow(
  targetMonth: Date,
  asOf: Date,
): { start: Date; end: Date; progress: MonthProgress } | null {
  const progress = monthProgress(targetMonth, asOf);
  if (progress.state === 'future') return null;
  const start = monthStart(targetMonth);
  if (progress.state === 'open') {
    return { start, end: endOfDay(asOf), progress };
  }
  return { start, end: monthEnd(targetMonth), progress };
}

/**
 * 對照月窗：傳入由目標月決定的經過天數。
 * - 目標 open：傳 progress.elapsed（例如 7 → 對照月 1～7 日）
 * - 目標 closed：傳對照月全長（daysInMonth(compareMonth)）
 */
export function alignedElapsedWindow(
  compareMonth: Date,
  elapsedDays: number,
): { start: Date; end: Date } {
  const start = monthStart(compareMonth);
  const total = daysInMonth(compareMonth);
  if (elapsedDays <= 0) {
    return { start, end: new Date(start.getTime() - 1) };
  }
  const day = Math.min(elapsedDays, total);
  return {
    start,
    end: new Date(compareMonth.getFullYear(), compareMonth.getMonth(), day, 23, 59, 59, 999),
  };
}

/** 依目標月狀態決定對照月應使用的經過天數。 */
export function comparisonElapsedDays(progress: MonthProgress, compareMonth: Date): number {
  if (progress.state === 'closed') return daysInMonth(compareMonth);
  if (progress.state === 'open') return progress.elapsed;
  return 0;
}
