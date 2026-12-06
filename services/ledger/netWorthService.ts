/**
 * 淨資產：所有帳戶餘額的實際加總（資產 − 負債），不做共同專案折半。
 *
 * 這裡的「成長」只反映帳面交易，不含股票未實現損益或房價變動；
 * 因此畫面要標示「帳面」，避免被當成投資報酬率。
 */
import type { CustomAccountMappings, RawRecord } from '../../types';
import {
  filterAndSortRecords,
  initializeAccountData,
  updateAccountBalancesAndSnapshots,
} from './aggregationService';
import type { RecordIndex } from '../core/recordIndex';
import { endOfDay, getDateKey } from '../core/parsing';

export interface NetWorthSnapshot {
  /** YYYY-MM-DD */
  asOf: string;
  assets: number;
  /** 負值。 */
  liabilities: number;
  netWorth: number;
}

export interface NetWorthGrowth {
  start: NetWorthSnapshot;
  end: NetWorthSnapshot;
  change: number;
  /** 期末 − 期初，除以期初淨資產；期初 ≤ 0 時無法計算。 */
  rate: number | null;
  /** 目標月份還沒結束。 */
  isPartial: boolean;
}

export interface NetWorthOptions {
  accountFilter?: readonly string[] | null;
  excludedAccounts?: readonly string[];
  customMappings?: CustomAccountMappings;
  /** 進行中的月份只算到這一天；預設今天。 */
  today?: Date;
  recordIndex?: RecordIndex;
}

function snapshotAt(
  records: RawRecord[],
  asOf: Date,
  options: NetWorthOptions,
): NetWorthSnapshot {
  const accountFilter = options.accountFilter ? [...options.accountFilter] : null;
  const { accountRunningBalances } = initializeAccountData(
    records,
    accountFilter,
    [...(options.excludedAccounts ?? [])],
    options.customMappings ?? {},
  );
  updateAccountBalancesAndSnapshots(
    filterAndSortRecords(records, null, asOf, options.recordIndex),
    accountRunningBalances,
  );

  let assets = 0;
  let liabilities = 0;
  Object.values(accountRunningBalances).forEach((rawBalance) => {
    const balance = Math.round(rawBalance);
    if (balance >= 0) assets += balance;
    else liabilities += balance;
  });

  return {
    asOf: getDateKey(asOf),
    assets,
    liabilities,
    netWorth: assets + liabilities,
  };
}

export function computeNetWorthAsOf(
  records: RawRecord[],
  asOf: Date,
  options: NetWorthOptions = {},
): NetWorthSnapshot {
  return snapshotAt(records, endOfDay(asOf), options);
}

export function computeNetWorthGrowth(
  records: RawRecord[],
  targetMonth: Date,
  options: NetWorthOptions = {},
): NetWorthGrowth {
  const monthStart = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), 1);
  const monthEnd = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0, 23, 59, 59, 999);
  const today = options.today ?? new Date();
  const endAsOf = monthEnd.getTime() > today.getTime() ? endOfDay(today) : monthEnd;
  const startAsOf = new Date(monthStart.getTime() - 1);

  const start = snapshotAt(records, endOfDay(startAsOf), options);
  const end = snapshotAt(records, endOfDay(endAsOf), options);
  const change = end.netWorth - start.netWorth;
  const rate = start.netWorth > 0 ? (change / start.netWorth) * 100 : null;

  return {
    start,
    end,
    change,
    rate,
    isPartial: monthEnd.getTime() > today.getTime(),
  };
}
