import type { RawRecord } from '../../types';
import {
  filterAndSortRecords,
  initializeAccountData,
  updateAccountBalancesAndSnapshots,
} from '../../services/aggregationService';
import { convertAmountToTwd } from '../../services/core/parsing';

export type AccountDisplayRecord = RawRecord & {
  isIncome: boolean;
  displayAmount: number;
  runningBalance: number;
  index: number;
};

export type AccountPeriodLedger = {
  displayRecords: AccountDisplayRecord[];
  totalBalance: number;
};

/**
 * 帳戶明細列表＋權威餘額。重計算，呼叫端應放在 InteractionManager／idle 之後。
 */
export function buildAccountPeriodLedger(options: {
  records: RawRecord[];
  accountName: string;
  periodStart: Date;
  periodEnd: Date;
}): AccountPeriodLedger {
  const { records, accountName, periodStart, periodEnd } = options;

  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const { accountRunningBalances } = initializeAccountData(records);
  const balanceCopy = { ...accountRunningBalances };
  const recordsUpToToday = filterAndSortRecords(records, null, today);
  updateAccountBalancesAndSnapshots(recordsUpToToday, balanceCopy);
  const totalBalance = Math.round(balanceCopy[accountName] || 0);

  const accountRecords = filterAndSortRecords(records).filter(
    (r) => r['收款(轉入)'] === accountName || r['付款(轉出)'] === accountName,
  );

  let runBal = 0;
  const processedRecords: AccountDisplayRecord[] = accountRecords.map((r, index) => {
    const amount = Math.round(convertAmountToTwd(r['金額'], r['幣別']));
    let isIncome = false;
    let displayAmount = 0;

    if (r['收款(轉入)'] === accountName) {
      runBal += amount;
      displayAmount = amount;
      isIncome = true;
    } else if (r['付款(轉出)'] === accountName) {
      runBal -= amount;
      displayAmount = amount;
      isIncome = false;
    }

    return {
      ...r,
      isIncome,
      displayAmount,
      runningBalance: runBal,
      index,
    };
  });

  const displayRecords = processedRecords
    .filter((r) => {
      if (!r.parsedDate) return false;
      return r.parsedDate >= periodStart && r.parsedDate <= periodEnd;
    })
    .sort((a, b) => b.index - a.index);

  return { displayRecords, totalBalance };
}
