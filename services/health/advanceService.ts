/**
 * 代墊（代付）對帳：把「我先墊出去的錢」與「已經收回的錢」分開累計。
 *
 * 收支 KPI 兩側都排除代付，所以代墊不會讓收入或支出看起來變好；
 * 但墊出去的錢仍然是資產，必須有地方看到「還沒收回多少」。
 */
import type { RawRecord } from '../../types';
import {
  convertAmountToTwd,
  endOfDay,
  getDateKey,
  isValidDate,
  normalizeDate,
} from '../core/parsing';

export type AdvanceDirection = 'paid' | 'recovered';

export interface AdvanceEntry {
  id: string;
  /** YYYY-MM-DD */
  dateKey: string;
  /** YYYY-MM */
  monthKey: string;
  direction: AdvanceDirection;
  /** 正的台幣金額。 */
  amount: number;
  account: string;
  subcategory: string;
  merchant: string;
  note: string;
  record: RawRecord;
}

export interface AdvanceMonthPoint {
  monthKey: string;
  paid: number;
  recovered: number;
  /** paid - recovered。 */
  net: number;
}

export interface AdvanceSummary {
  paidTotal: number;
  recoveredTotal: number;
  /** 還沒收回的金額；負值代表收回比墊出多（通常是漏記墊付）。 */
  outstanding: number;
  paidCount: number;
  recoveredCount: number;
  firstDate: string | null;
  lastDate: string | null;
  /** 由舊到新。 */
  months: AdvanceMonthPoint[];
  /** 由新到舊，可直接餵給明細列表。 */
  entries: AdvanceEntry[];
  records: RawRecord[];
  /**
   * 先進先出沖銷後，最久還沒被收回的一筆墊付。
   * 只用來顯示「這筆放多久了」，不代表實際對應關係。
   */
  oldestOutstandingDate: string | null;
  oldestOutstandingDays: number | null;
  /** 先進先出後仍有餘額的墊付筆數。 */
  outstandingCount: number;
}

export interface AdvanceOptions {
  /** 只算到這一天（含當日）；預設全部。 */
  through?: Date;
  /** 只看這些帳戶；null／undefined 代表全部。 */
  accountFilter?: readonly string[] | null;
  /** 資產頁隱藏的帳戶。 */
  excludedAccounts?: readonly string[];
}

const EMPTY_SUMMARY: AdvanceSummary = {
  paidTotal: 0,
  recoveredTotal: 0,
  outstanding: 0,
  paidCount: 0,
  recoveredCount: 0,
  firstDate: null,
  lastDate: null,
  months: [],
  entries: [],
  records: [],
  oldestOutstandingDate: null,
  oldestOutstandingDays: null,
  outstandingCount: 0,
};

const mainCategory = (record: RawRecord): string =>
  String(record['分類'] || record['主類別'] || '').trim();

const subCategory = (record: RawRecord): string =>
  String(record['子分類'] || record['子類別'] || '').trim();

/** 我幫別人墊錢：付款出去、沒有收款，分類是「其他／代付」。 */
export function isAdvanceExpense(record: RawRecord): boolean {
  if (String(record['收款(轉入)'] || '').trim()) return false;
  return mainCategory(record) === '其他' && subCategory(record) === '代付';
}

/** 收回代墊：收款進來、沒有付款，分類「代付」（子分類可能是代付或退貨）。 */
export function isAdvanceRecovery(record: RawRecord): boolean {
  if (String(record['付款(轉出)'] || '').trim()) return false;
  return mainCategory(record) === '代付';
}

export function isAdvanceRecord(record: RawRecord): boolean {
  return isAdvanceExpense(record) || isAdvanceRecovery(record);
}

function advanceDirection(record: RawRecord): AdvanceDirection | null {
  if (isAdvanceExpense(record)) return 'paid';
  if (isAdvanceRecovery(record)) return 'recovered';
  return null;
}

function advanceAccount(record: RawRecord, direction: AdvanceDirection): string {
  const account = direction === 'paid'
    ? record['付款(轉出)']
    : record['收款(轉入)'];
  return String(account || '').trim();
}

function advanceMerchant(record: RawRecord): string {
  const merchant = String(record['商家(公司)'] || '').trim();
  if (merchant) return merchant;
  const note = String(record['備註'] || '').trim();
  return note ? note.split(/\r?\n/)[0].slice(0, 48) : '';
}

function toEntry(record: RawRecord, direction: AdvanceDirection): AdvanceEntry | null {
  const date = normalizeDate(record['日期']);
  if (!isValidDate(date)) return null;

  const amount = Math.round(Math.abs(convertAmountToTwd(record['金額'], record['幣別'])));
  if (amount <= 0) return null;

  const dateKey = getDateKey(date);
  return {
    id: String(record.id || record['Id'] || record['uid'] || `${dateKey}-${direction}-${amount}`),
    dateKey,
    monthKey: dateKey.slice(0, 7),
    direction,
    amount,
    account: advanceAccount(record, direction),
    subcategory: subCategory(record),
    merchant: advanceMerchant(record),
    note: String(record['備註'] || '').trim(),
    record,
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 先進先出：把收回的金額依時間順序沖掉最早的墊付。
 * 剩下的就是「還沒收回」的墊付，最舊的那筆用來顯示帳齡。
 */
function buildAdvanceAging(
  entries: AdvanceEntry[],
  through: Date,
): Pick<AdvanceSummary, 'oldestOutstandingDate' | 'oldestOutstandingDays' | 'outstandingCount'> {
  const paid = entries
    .filter((entry) => entry.direction === 'paid')
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.id.localeCompare(b.id));
  if (paid.length === 0) {
    return { oldestOutstandingDate: null, oldestOutstandingDays: null, outstandingCount: 0 };
  }

  const queue = paid.map((entry) => ({ dateKey: entry.dateKey, remaining: entry.amount }));
  const recovered = entries
    .filter((entry) => entry.direction === 'recovered')
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.id.localeCompare(b.id));

  let cursor = 0;
  for (const recovery of recovered) {
    let left = recovery.amount;
    while (left > 0.5 && cursor < queue.length) {
      const head = queue[cursor];
      const take = Math.min(left, head.remaining);
      head.remaining -= take;
      left -= take;
      if (head.remaining <= 0.5) cursor += 1;
    }
  }

  const outstanding = queue.filter((item) => item.remaining > 0.5);
  if (outstanding.length === 0) {
    return { oldestOutstandingDate: null, oldestOutstandingDays: null, outstandingCount: 0 };
  }

  const oldest = outstanding[0].dateKey;
  const oldestDate = normalizeDate(oldest);
  const days = isValidDate(oldestDate)
    ? Math.max(0, Math.floor((through.getTime() - oldestDate.getTime()) / DAY_MS))
    : null;

  return {
    oldestOutstandingDate: oldest,
    oldestOutstandingDays: days,
    outstandingCount: outstanding.length,
  };
}

/**
 * 代墊帳：累計墊付 − 累計收回。收支 KPI 不會用到這個數字。
 */
export function buildAdvanceSummary(  records: RawRecord[],
  options: AdvanceOptions = {},
): AdvanceSummary {
  if (records.length === 0) return EMPTY_SUMMARY;

  const through = options.through ? endOfDay(options.through).getTime() : null;
  const allowed = options.accountFilter
    ? new Set(options.accountFilter)
    : null;
  const excluded = new Set(options.excludedAccounts ?? []);

  const entries: AdvanceEntry[] = [];
  for (const record of records) {
    const direction = advanceDirection(record);
    if (!direction) continue;

    const date = normalizeDate(record['日期']);
    if (!isValidDate(date)) continue;
    if (through !== null && date.getTime() > through) continue;

    const account = advanceAccount(record, direction);
    if (account && excluded.has(account)) continue;
    if (allowed && !allowed.has(account)) continue;

    const entry = toEntry(record, direction);
    if (entry) entries.push(entry);
  }

  if (entries.length === 0) return EMPTY_SUMMARY;

  entries.sort((a, b) => (
    a.dateKey === b.dateKey
      ? b.amount - a.amount
      : b.dateKey.localeCompare(a.dateKey)
  ));

  const monthMap = new Map<string, AdvanceMonthPoint>();
  let paidTotal = 0;
  let recoveredTotal = 0;
  let paidCount = 0;
  let recoveredCount = 0;

  for (const entry of entries) {
    const point = monthMap.get(entry.monthKey) ?? {
      monthKey: entry.monthKey,
      paid: 0,
      recovered: 0,
      net: 0,
    };
    if (entry.direction === 'paid') {
      paidTotal += entry.amount;
      paidCount += 1;
      point.paid += entry.amount;
    } else {
      recoveredTotal += entry.amount;
      recoveredCount += 1;
      point.recovered += entry.amount;
    }
    point.net = point.paid - point.recovered;
    monthMap.set(entry.monthKey, point);
  }

  const sortedMonths = [...monthMap.values()].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  const ascending = [...entries].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const aging = buildAdvanceAging(entries, options.through ?? new Date());

  return {
    paidTotal,
    recoveredTotal,
    outstanding: paidTotal - recoveredTotal,
    paidCount,
    recoveredCount,
    firstDate: ascending[0]?.dateKey ?? null,
    lastDate: ascending[ascending.length - 1]?.dateKey ?? null,
    months: sortedMonths,
    entries,
    records: ascending.map((entry) => entry.record),
    ...aging,
  };
}
