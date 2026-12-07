/**
 * 消費行為統計（星期／時段／單筆）。
 */
import { RawRecord } from '../../types';
import { formatYmdDate } from '../../utils/dateUtils';
import { HEALTH_DEFAULT_CONFIG, resolveHealthMonthView } from './financialHealthAggregate';
import { getIncomeExpenseRows } from './financialHealthScope';
import {
  expenseAbs,
  inMonthOrWindow,
  isExpense,
  recordDate,
  roundMoney,
} from './financialHealthHelpers';
import type { BehaviorStats, HealthScopeOptions } from './financialHealthTypes';

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

function parseHour(timeStr: string): number | null {
  if (!timeStr) return null;
  const cleaned = timeStr.replace(':', '');
  if (cleaned.length >= 2 && /^\d+$/.test(cleaned.slice(0, 2))) {
    const h = parseInt(cleaned.slice(0, 2), 10);
    if (h >= 0 && h <= 23) return h;
  }
  return null;
}

export function computeBehaviorStats(
  records: RawRecord[],
  targetMonth: Date,
  scope?: HealthScopeOptions
): BehaviorStats {
  const rows = getIncomeExpenseRows(records, scope).filter(isExpense);
  const view = resolveHealthMonthView(rows, targetMonth, HEALTH_DEFAULT_CONFIG, scope);
  const dateWindow = view?.window ?? undefined;
  const byWeekday = WEEKDAY_LABELS.map((label) => ({ label: `星期${label}`, amount: 0 }));
  const byMonthThird = [
    { label: '1–10 日', amount: 0 },
    { label: '11–20 日', amount: 0 },
    { label: '21–31 日', amount: 0 },
  ];
  const hourBuckets = [
    { label: '凌晨', amount: 0 }, // 0-5
    { label: '上午', amount: 0 }, // 6-11
    { label: '下午', amount: 0 }, // 12-17
    { label: '晚上', amount: 0 }, // 18-23
  ];
  let timedCount = 0;
  let largestTxn: BehaviorStats['largestTxn'] = null;
  const byDay: Record<string, number> = {};
  let txnCount = 0;
  let expenseSum = 0;

  // 未來月：空行為統計
  if (!view) {
    return {
      byWeekday: byWeekday.map((x) => ({ ...x, amount: 0 })),
      byMonthThird: byMonthThird.map((x) => ({ ...x, amount: 0 })),
      byHourBucket: null,
      hasReliableTime: false,
      largestTxn: null,
      maxSpendDay: null,
      avgDaily: 0,
      avgTxn: 0,
      txnCount: 0,
    };
  }

  for (const r of rows) {
    const d = recordDate(r);
    if (!inMonthOrWindow(d, targetMonth, dateWindow)) continue;
    const amt = expenseAbs(r);
    txnCount += 1;
    expenseSum += amt;

    byWeekday[d.getDay()].amount += amt;
    const day = d.getDate();
    if (day <= 10) byMonthThird[0].amount += amt;
    else if (day <= 20) byMonthThird[1].amount += amt;
    else byMonthThird[2].amount += amt;

    const hour = parseHour(r['時間'] || '');
    if (hour !== null) {
      timedCount += 1;
      if (hour < 6) hourBuckets[0].amount += amt;
      else if (hour < 12) hourBuckets[1].amount += amt;
      else if (hour < 18) hourBuckets[2].amount += amt;
      else hourBuckets[3].amount += amt;
    }

    const merchant = (r['商家'] || r['名稱'] || '未命名').trim() || '未命名';
    if (!largestTxn || amt > largestTxn.amount) {
      largestTxn = { amount: roundMoney(amt), merchant, date: formatYmdDate(d) };
    }

    const key = formatYmdDate(d);
    byDay[key] = (byDay[key] || 0) + amt;
  }

  let maxSpendDay: BehaviorStats['maxSpendDay'] = null;
  for (const [date, amount] of Object.entries(byDay)) {
    if (!maxSpendDay || amount > maxSpendDay.amount) {
      maxSpendDay = { date, amount: roundMoney(amount) };
    }
  }

  // Reliable time if at least 30% of txns have non-default variety (not all same hour)
  const nonZeroBuckets = hourBuckets.filter((b) => b.amount > 0).length;
  const hasReliableTime = timedCount >= 5 && nonZeroBuckets >= 2;

  // 開月用 asOf 經過天數；關閉月用整月天數（與 progress 一致）
  const daysElapsed = Math.max(1, view.progress.elapsed);

  return {
    byWeekday: byWeekday.map((x) => ({ ...x, amount: roundMoney(x.amount) })),
    byMonthThird: byMonthThird.map((x) => ({ ...x, amount: roundMoney(x.amount) })),
    byHourBucket: hasReliableTime
      ? hourBuckets.map((x) => ({ ...x, amount: roundMoney(x.amount) }))
      : null,
    hasReliableTime,
    largestTxn,
    maxSpendDay,
    avgDaily: roundMoney(expenseSum / daysElapsed),
    avgTxn: txnCount ? roundMoney(expenseSum / txnCount) : 0,
    txnCount,
  };
}
