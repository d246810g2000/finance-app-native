import type { RawRecord, TransformedRecord, CustomAccountMappings } from '../../types';
import { filterAndSortRecords } from './aggregationService';
import type { RecordIndex } from '../core/recordIndex';
import { countExpenses, presentCountedExpense } from './monthExpenseLedger';

export type BurdenSplitSummary = {
  personalFull: number;
  sharedShare: number;
  sharedGross: number;
  untaggedFull: number;
  personalCount: number;
  sharedCount: number;
  untaggedCount: number;
};

export type BurdenExpenseLists = {
  personal: TransformedRecord[];
  shared: TransformedRecord[];
  untagged: TransformedRecord[];
};


/** 個人全額與共同份額的支出明細。共同份額列的金額已是 50%。 */
export const listBurdenExpenses = (
  rawRecords: RawRecord[],
  startDate: Date | null,
  endDate: Date | null,
  options: { splitProjects?: string[]; recordIndex?: RecordIndex } = {}
): BurdenExpenseLists => {
  const rows = countExpenses(filterAndSortRecords(rawRecords, startDate, endDate, options.recordIndex), {
    splitProjects: options.splitProjects ?? [],
    includedProjects: [],
    projectGroups: {},
  });
  return {
    personal: rows.filter((row) => row.side === 'personal').map((row) => row.display),
    shared: rows.filter((row) => row.side === 'shared').map(presentCountedExpense),
    untagged: rows.filter((row) => row.side === 'untagged').map(presentCountedExpense),
  };
};

/** 個人全額負擔 vs 共同相關（你的 50% 份額） */
export const summarizePersonalVsSharedBurden = (
  rawRecords: RawRecord[],
  startDate: Date | null,
  endDate: Date | null,
  options: {
    splitProjects?: string[];
    customMappings?: CustomAccountMappings;
    recordIndex?: RecordIndex;
  } = {}
): BurdenSplitSummary => {
  const { personal, shared, untagged } = listBurdenExpenses(rawRecords, startDate, endDate, options);
  const personalFull = personal.reduce((sum, row) => sum + Math.abs(row['金額'] || 0), 0);
  const sharedShare = shared.reduce((sum, row) => sum + Math.abs(row['金額'] || 0), 0);
  const untaggedFull = untagged.reduce((sum, row) => sum + Math.abs(row['金額'] || 0), 0);
  return {
    personalFull: Math.round(personalFull),
    sharedShare: Math.round(sharedShare),
    sharedGross: Math.round(sharedShare * 2),
    untaggedFull: Math.round(untaggedFull),
    personalCount: personal.length,
    sharedCount: shared.length,
    untaggedCount: untagged.length,
  };
};
