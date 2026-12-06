import type { RawRecord } from '../../types';
import {
  filterAndSortRecords,
  initializeAccountData,
  updateAccountBalancesAndSnapshots,
} from '../../services/ledger/aggregationService';
import type { RecordIndex } from '../../services/core/recordIndex';
import { convertAmountToTwd } from '../../services/core/parsing';
import { getRawRecordDate } from '../../services/core/rawRecord';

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
  recordIndex?: RecordIndex;
}): AccountPeriodLedger {
  const { records, accountName, periodStart, periodEnd, recordIndex } = options;

  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const { accountRunningBalances } = initializeAccountData(records);
  const balanceCopy = { ...accountRunningBalances };
  const recordsUpToToday = filterAndSortRecords(records, null, today, recordIndex);
  updateAccountBalancesAndSnapshots(recordsUpToToday, balanceCopy);
  const totalBalance = Math.round(balanceCopy[accountName] || 0);

  const accountRecords = filterAndSortRecords(records, null, null, recordIndex).filter(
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
      const date = getRawRecordDate(r);
      return !!date && date >= periodStart && date <= periodEnd;
    })
    .sort((a, b) => b.index - a.index);

  return { displayRecords, totalBalance };
}
