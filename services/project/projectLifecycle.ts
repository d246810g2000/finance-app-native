import type { RawRecord } from '../../types';
import { convertAmountToTwd } from '../core/parsing';

export type ProjectLifecycle = {
  name: string;
  totalExpense: number;
  recordCount: number;
  firstDate: string;
  lastDate: string;
  monthSpan: number;
  monthlySpend: { month: string; amount: number }[];
};

const formatYmdDisplay = (ymd: string): string => {
  if (!ymd || ymd.length < 8) return ymd;
  return `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}`;
};

/** 大額／長期專案生命週期（全期間支出，不受列表日期篩選限制；不含未來日期） */
export const computeProjectLifecycles = (
  rawRecords: RawRecord[],
  excludeTravel = true
): ProjectLifecycle[] => {
  const buckets: {
    [name: string]: { expense: number; count: number; dates: string[]; byMonth: { [m: string]: number } };
  } = {};

  const now = new Date();
  const todayYmd =
    `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;

  rawRecords.forEach((row) => {
    const cat = row['分類'] || row['主類別'] || '';
    if (cat === 'SYSTEM' || cat === '代付' || cat === '轉帳') return;
    const pay = row['付款(轉出)'];
    const recv = row['收款(轉入)'];
    if (!pay || recv) return;
    const name = (row['專案'] || '').trim();
    if (!name) return;
    if (excludeTravel && /^\d{6}-/.test(name)) return;

    const date = (row['日期'] || '').toString();
    const ymd = date.replace(/\D/g, '').slice(0, 8);
    // 略過未來排程／預記帳
    if (ymd.length >= 8 && ymd > todayYmd) return;

    const amount = Math.abs(convertAmountToTwd(row['金額'], row['幣別']));

    if (!buckets[name]) buckets[name] = { expense: 0, count: 0, dates: [], byMonth: {} };
    buckets[name].expense += amount;
    buckets[name].count += 1;
    if (ymd.length >= 8) {
      buckets[name].dates.push(ymd);
      const monthKey = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}`;
      buckets[name].byMonth[monthKey] = (buckets[name].byMonth[monthKey] || 0) + amount;
    }
  });

  return Object.entries(buckets)
    .map(([name, b]) => {
      const sortedDates = [...b.dates].sort();
      const first = sortedDates[0] || '';
      const last = sortedDates[sortedDates.length - 1] || '';
      let monthSpan = 1;
      if (first.length >= 6 && last.length >= 6) {
        const fy = parseInt(first.slice(0, 4), 10);
        const fm = parseInt(first.slice(4, 6), 10);
        const ly = parseInt(last.slice(0, 4), 10);
        const lm = parseInt(last.slice(4, 6), 10);
        monthSpan = Math.max(1, (ly - fy) * 12 + (lm - fm) + 1);
      }
      const monthlySpend = Object.entries(b.byMonth)
        .sort(([a], [c]) => a.localeCompare(c))
        .map(([month, amount]) => ({ month, amount: Math.round(amount) }));
      const totalExpense = Math.round(b.expense);
      return {
        name,
        totalExpense,
        recordCount: b.count,
        firstDate: formatYmdDisplay(first),
        lastDate: formatYmdDisplay(last),
        monthSpan,
        monthlySpend,
      };
    })
    .sort((a, b) => b.totalExpense - a.totalExpense);
};
