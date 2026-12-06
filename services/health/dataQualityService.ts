/**
 * 資料品質：重複記帳候選與未標專案支出。
 *
 * 只讀不改資料。健檢頁與 AI context 都用這一支，
 * 避免出現「AI 說 31 組、畫面說 40 組」這種兩套判定。
 *
 * 判定刻意保守：
 * - 重複候選只認「同日期、同金額、同主分類、同子分類、同帳戶、同專案」的支出。
 *   不同專案的相似紀錄是刻意分開記的（例如旅遊用共享卡與樂天各記一筆），不列入。
 * - 代付、轉帳、SYSTEM 由 transactionKind 過濾掉，不會出現在未標專案裡。
 */
import type { RawRecord } from '../../types';
import { buildRecordIndex, type NormalizedRecord } from '../core/recordIndex';

export interface DuplicateCandidateGroup {
  /** 內部比對用，畫面不需要顯示。 */
  key: string;
  dateKey: string;
  amountTwd: number;
  category: string;
  subcategory: string;
  account: string;
  project: string;
  /** 同一組的原始紀錄，維持日期遞增順序。 */
  records: RawRecord[];
}

export interface UntaggedBucket {
  label: string;
  count: number;
  amountTwd: number;
}

export interface UntaggedExpenseSummary {
  count: number;
  amountTwd: number;
  /** 同期所有支出的總額（含已標專案），用來算佔比。 */
  expenseTotalTwd: number;
  /** 0～1。 */
  share: number;
  buckets: UntaggedBucket[];
}

export interface DataQualityReport {
  duplicateGroups: DuplicateCandidateGroup[];
  duplicateRecordCount: number;
  untagged: UntaggedExpenseSummary;
  /** 非 SYSTEM 且有日期的筆數，作為比率分母。 */
  datedCount: number;
  missingTimeCount: number;
  futureDatedCount: number;
  foreignCurrencyCount: number;
  emptyMerchantFieldCount: number;
  /** 任何需要使用者看一眼的項目數（重複組數 + 未標筆數）。 */
  issueCount: number;
}

export interface DataQualityOptions {
  excludedAccounts?: readonly string[];
  /** 進行中的月份用「今天」判斷未來日期；預設為現在。 */
  today?: Date;
}

function endOfDay(value: Date): number {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate(), 23, 59, 59, 999).getTime();
}

function duplicateKey(record: NormalizedRecord): string {
  return [
    record.dateKey,
    Math.round(record.amountTwd),
    record.category,
    record.subcategory,
    record.expenseAccount,
    record.project,
  ].join('|');
}

function emptyUntagged(): UntaggedExpenseSummary {
  return { count: 0, amountTwd: 0, expenseTotalTwd: 0, share: 0, buckets: [] };
}

export function buildDataQualityReport(
  records: RawRecord[],
  options: DataQualityOptions = {},
): DataQualityReport {
  const index = buildRecordIndex(records);
  const excluded = new Set((options.excludedAccounts ?? []).map((name) => name.trim()));
  const todayEnd = endOfDay(options.today ?? new Date());

  const duplicateBuckets = new Map<string, NormalizedRecord[]>();
  const untaggedBuckets = new Map<string, { count: number; amountTwd: number }>();

  let datedCount = 0;
  let missingTimeCount = 0;
  let futureDatedCount = 0;
  let foreignCurrencyCount = 0;
  let emptyMerchantFieldCount = 0;
  let expenseTotalTwd = 0;
  let untaggedCount = 0;
  let untaggedAmount = 0;

  for (const record of index.normalized) {
    if (record.isSystem || record.dateTs === null) continue;
    if (record.account && excluded.has(record.account)) continue;

    datedCount += 1;
    if (!String(record.raw['時間'] ?? '').trim()) missingTimeCount += 1;
    if (record.dateTs > todayEnd) futureDatedCount += 1;
    const currency = String(record.raw['幣別'] ?? '').trim();
    if (currency && currency !== 'TWD') foreignCurrencyCount += 1;
    if (!String(record.raw['商家(公司)'] ?? '').trim()) emptyMerchantFieldCount += 1;

    if (record.transactionKind !== 'expense') continue;

    const amount = Math.abs(record.amountTwd);
    expenseTotalTwd += amount;

    const key = duplicateKey(record);
    const bucket = duplicateBuckets.get(key);
    if (bucket) bucket.push(record);
    else duplicateBuckets.set(key, [record]);

    if (record.project) continue;

    untaggedCount += 1;
    untaggedAmount += amount;
    const label = record.subcategory || record.category || '未分類';
    const existing = untaggedBuckets.get(label);
    if (existing) {
      existing.count += 1;
      existing.amountTwd += amount;
    } else {
      untaggedBuckets.set(label, { count: 1, amountTwd: amount });
    }
  }

  const duplicateGroups: DuplicateCandidateGroup[] = [];
  for (const [key, rows] of duplicateBuckets) {
    if (rows.length < 2) continue;
    const first = rows[0];
    duplicateGroups.push({
      key,
      dateKey: first.dateKey || '',
      amountTwd: Math.abs(first.amountTwd),
      category: first.category,
      subcategory: first.subcategory,
      account: first.expenseAccount,
      project: first.project,
      records: rows.map((row) => row.raw),
    });
  }
  duplicateGroups.sort((left, right) => (
    right.dateKey.localeCompare(left.dateKey) || right.amountTwd - left.amountTwd
  ));

  const buckets = Array.from(untaggedBuckets.entries())
    .map(([label, value]) => ({ label, ...value }))
    .sort((left, right) => right.amountTwd - left.amountTwd);

  const untagged: UntaggedExpenseSummary = untaggedCount === 0
    ? { ...emptyUntagged(), expenseTotalTwd }
    : {
        count: untaggedCount,
        amountTwd: untaggedAmount,
        expenseTotalTwd,
        share: expenseTotalTwd > 0 ? untaggedAmount / expenseTotalTwd : 0,
        buckets,
      };

  const duplicateRecordCount = duplicateGroups.reduce((sum, group) => sum + group.records.length, 0);

  return {
    duplicateGroups,
    duplicateRecordCount,
    untagged,
    datedCount,
    missingTimeCount,
    futureDatedCount,
    foreignCurrencyCount,
    emptyMerchantFieldCount,
    issueCount: duplicateGroups.length + untaggedCount,
  };
}

/** 重複候選的完整紀錄（依組別相鄰排列，方便在明細裡一組一組看）。 */
export function flattenDuplicateRecords(report: DataQualityReport): RawRecord[] {
  return report.duplicateGroups.flatMap((group) => group.records);
}

/** 未標專案的完整紀錄。 */
export function flattenUntaggedRecords(records: RawRecord[], options: DataQualityOptions = {}): RawRecord[] {
  const excluded = new Set((options.excludedAccounts ?? []).map((name) => name.trim()));
  const index = buildRecordIndex(records);
  return index.normalized
    .filter((record) => (
      !record.isSystem
      && record.dateTs !== null
      && record.transactionKind === 'expense'
      && !record.project
      && !(record.account && excluded.has(record.account))
    ))
    .map((record) => record.raw);
}

export interface UntaggedGroup {
  label: string;
  count: number;
  amountTwd: number;
  records: RawRecord[];
}

/**
 * 未標專案依「子分類」分組，附上原始紀錄，供批次指定專案。
 * 與報表用同一個判定，避免清單筆數和卡片對不上。
 */
export function groupUntaggedRecords(
  records: RawRecord[],
  options: DataQualityOptions = {},
): UntaggedGroup[] {
  const excluded = new Set((options.excludedAccounts ?? []).map((name) => name.trim()));
  const index = buildRecordIndex(records);
  const groups = new Map<string, UntaggedGroup>();

  index.normalized.forEach((record) => {
    if (record.isSystem || record.dateTs === null) return;
    if (record.transactionKind !== 'expense' || record.project) return;
    if (record.account && excluded.has(record.account)) return;

    const label = record.subcategory || record.category || '未分類';
    const existing = groups.get(label) ?? { label, count: 0, amountTwd: 0, records: [] };
    existing.count += 1;
    existing.amountTwd += Math.abs(record.amountTwd);
    existing.records.push(record.raw);
    groups.set(label, existing);
  });

  return Array.from(groups.values())
    .map((group) => ({ ...group, amountTwd: Math.round(group.amountTwd) }))
    .sort((left, right) => right.amountTwd - left.amountTwd);
}
