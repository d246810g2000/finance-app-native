import type { AccountsSummaryMap, TransformedRecord, TrendDataPoint } from '../../types';
import type { RawRecord } from '../../types';
import {
  filterAndSortRecords,
  initializeAccountData,
  processAndAggregateRecords,
} from '../../services/ledger/aggregationService';
import type { RecordIndex } from '../../services/core/recordIndex';
import { transformRecord } from '../../services/records/recordTransform';
import {
  incomeRule,
  isReimbursementCategory,
  splitFactor,
} from '../../services/ledger/incomeScope';
import { ASSET_CLASSES, getAssetClass } from '../../config/constants';

export interface DashboardAggregation {
  aggregatedSummary: AccountsSummaryMap;
  dailyTrend: TrendDataPoint[];
  periodSummary: { totalBalance: number; totalIncome: number; totalExpense: number };
  previousPeriodSummary: { totalBalance: number; totalIncome: number; totalExpense: number };
}

export interface DashboardAggregationInput {
  records: RawRecord[];
  startDate: Date;
  endDate: Date;
  accountFilter: string[] | null;
  excludedAccounts: string[];
  /** 共同專案折半設定；收支 KPI 與健檢共用，帳戶餘額不受影響。 */
  splitProjects?: string[];
  recordIndex?: RecordIndex;
}

const EMPTY_AGGREGATION: DashboardAggregation = {
  aggregatedSummary: {},
  dailyTrend: [],
  periodSummary: { totalBalance: 0, totalIncome: 0, totalExpense: 0 },
  previousPeriodSummary: { totalBalance: 0, totalIncome: 0, totalExpense: 0 },
};

export function buildDashboardAggregation(input: DashboardAggregationInput): DashboardAggregation {
  if (input.records.length === 0) return EMPTY_AGGREGATION;
  return processAndAggregateRecords(
    input.records,
    input.startDate,
    input.endDate,
    input.accountFilter,
    input.excludedAccounts,
    {},
    input.splitProjects ?? [],
    input.recordIndex,
  );
}

export interface KpiRecordsInput {
  records: RawRecord[];
  startDate: Date;
  endDate: Date;
  accountFilter: string[] | null;
  excludedAccounts: string[];
  splitProjects?: string[];
  kind: 'income' | 'expense';
  recordIndex?: RecordIndex;
}

/**
 * 首頁 KPI 的明細列：口徑與 processAndAggregateRecords 完全相同。
 * 回傳的金額已依個人份額折半，所以列表合計會等於卡片上的數字。
 */
export function buildKpiRecords(input: KpiRecordsInput): TransformedRecord[] {
  const { accountRunningBalances } = initializeAccountData(
    input.records,
    input.accountFilter,
    input.excludedAccounts,
  );
  const inScope = (account: string): boolean => Boolean(
    account
    && Object.prototype.hasOwnProperty.call(accountRunningBalances, account)
    && (!input.accountFilter || input.accountFilter.includes(account)),
  );

  const result: TransformedRecord[] = [];
  for (const row of filterAndSortRecords(input.records, input.startDate, input.endDate, input.recordIndex)) {
    const receive = String(row['收款(轉入)'] || '');
    const pay = String(row['付款(轉出)'] || '');
    const isIncome = inScope(receive) && !inScope(pay);
    const isExpense = inScope(pay) && !inScope(receive);
    if (input.kind === 'income' && !isIncome) continue;
    if (input.kind === 'expense' && !isExpense) continue;

    const main = String(row['分類'] || row['主類別'] || '');
    const sub = String(row['子分類'] || '');
    if (isIncome && !incomeRule(main, sub).countsAsIncome) continue;
    if (isExpense && isReimbursementCategory(main, sub)) continue;

    const transformed = transformRecord(row);
    if (!transformed) continue;
    const single = Array.isArray(transformed) ? transformed[0] : transformed;
    const factor = splitFactor(
      String(row['專案'] || ''),
      input.splitProjects ?? [],
      isIncome ? receive : pay,
    );
    result.push(factor === 1 ? single : { ...single, '金額': single['金額'] * factor });
  }
  return result;
}

export interface AccountTableAccount {
  name: string;
  balance: number;
  originalCategory: string;
}

export interface AccountTableSubGroup {
  name: string;
  accounts: AccountTableAccount[];
  totalBalance: number;
}

export interface AccountTableGroup {
  category: string;
  accounts: AccountTableAccount[];
  subGroups: AccountTableSubGroup[];
  isCollapsed: boolean;
  totalBalance: number;
  percentage: number;
}

export interface AccountTableData {
  groups: AccountTableGroup[];
  totalAbsoluteSum: number;
  hasAnyAccounts: boolean;
}

export function buildAccountTableData(
  aggregatedSummary: AccountsSummaryMap,
  collapsedGroups: Set<string>,
): AccountTableData {
  const groupsMap = new Map<string, AccountTableGroup>();

  Object.keys(ASSET_CLASSES).forEach((assetClass) => {
    groupsMap.set(assetClass, {
      category: assetClass,
      accounts: [],
      subGroups: [],
      isCollapsed: collapsedGroups.has(assetClass),
      totalBalance: 0,
      percentage: 0,
    });
  });

  Object.entries(aggregatedSummary).forEach(([accountName, accData]) => {
    if (accData.balance === 0) return;

    const originalCategory = accData.category || '未分類';
    const assetClass = getAssetClass(originalCategory);
    const group = groupsMap.get(assetClass);
    if (!group) return;

    const newAcc = { name: accountName, balance: accData.balance, originalCategory };
    group.accounts.push(newAcc);

    let subGroup = group.subGroups.find((sg) => sg.name === originalCategory);
    if (!subGroup) {
      subGroup = { name: originalCategory, accounts: [], totalBalance: 0 };
      group.subGroups.push(subGroup);
    }
    subGroup.accounts.push(newAcc);
    subGroup.totalBalance += accData.balance;
    group.totalBalance += accData.balance;
  });

  const groups = Array.from(groupsMap.values());

  groups.forEach((g) => {
    g.accounts.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
    g.subGroups.sort((a, b) => Math.abs(b.totalBalance) - Math.abs(a.totalBalance));
    g.subGroups.forEach((sg) => {
      sg.accounts.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
    });
  });

  const totalAbsoluteSum = groups.reduce((sum, g) => sum + Math.abs(g.totalBalance), 0);
  groups.forEach((g) => {
    g.percentage = totalAbsoluteSum > 0 ? (Math.abs(g.totalBalance) / totalAbsoluteSum) * 100 : 0;
  });

  return {
    groups,
    totalAbsoluteSum,
    hasAnyAccounts: groups.some((g) => g.accounts.length > 0),
  };
}
