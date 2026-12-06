import type { RawRecord, TransformedRecord, BudgetGlobalConfig, CustomAccountMappings, ExpenseSpike } from '../../types';
import { filterAndSortRecords } from './aggregationService';
import type { RecordIndex } from '../core/recordIndex';
import { countedExpenseAmount, isCountableExpense } from './expenseAccounting';
import { resolveExpenseSplitFactor } from '../core/attribution';
import { transformRecord } from '../records/recordTransform';

export const getCategoryAverage = (
  records: RawRecord[],
  category: string,
  config: BudgetGlobalConfig
): number => {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-11

  // Start date: 1st day of 3 months ago
  // End date: Last day of previous month
  const endDate = new Date(currentYear, currentMonth, 0); // Last day of prev month
  const startDate = new Date(currentYear, currentMonth - 3, 1); // 1st day of 3 months ago

  let totalAmount = 0;

  // Convert Date to YYYYMMDD string for comparison
  const toYMD = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}${m}${day}`;
  }

  const startYMD = toYMD(startDate);
  const endYMD = toYMD(endDate);

  records.forEach(r => {
    // Date Check
    if (!r['日期'] || r['日期'] < startYMD || r['日期'] > endYMD) return;

    // Category Check
    if (r['分類'] !== category) return;

    if (!isCountableExpense(r)) return;
    const project = r['專案'] || '';
    if (!config.includedProjects.includes(project)) return;
    totalAmount += countedExpenseAmount(r, config.splitProjects);
  });

  return Math.round(totalAmount / 3);
};

// 財務健檢：偵測異常消費 (Expense Spike Detection)
export const detectExpenseSpikes = (
  rawRecords: RawRecord[],
  startDate: Date,
  endDate: Date,
  accountFilter: string[] | null = null,
  customMappings: CustomAccountMappings = {},
  projectFilter: string[] | null = null,
  splitProjects: string[] | null = null,
  recordIndex?: RecordIndex,
): ExpenseSpike[] => {
  // 1. 計算本期天數 (L)
  const durationMs = endDate.getTime() - startDate.getTime();
  const durationDays = Math.ceil(durationMs / (1000 * 60 * 60 * 24)) + 1;

  // 2. 定義歷史對照期：[startDate - L * 3, startDate - 1 day]
  const ONE_DAY_MS = 1000 * 60 * 60 * 24;
  const historyEndDate = new Date(startDate.getTime() - ONE_DAY_MS);
  historyEndDate.setHours(23, 59, 59, 999);
  const historyStartDate = new Date(startDate.getTime() - durationDays * 3 * ONE_DAY_MS);
  historyStartDate.setHours(0, 0, 0, 0);

  // 3. 統計本期各分類的支出
  const currentRecords = filterAndSortRecords(rawRecords, startDate, endDate, recordIndex);
  const currentSpentByCategory: { [cat: string]: number } = {};
  const currentCategoryRecordsMap: { [cat: string]: RawRecord[] } = {};

  const processExpenseRow = (row: RawRecord, targetMap: { [cat: string]: number }, collectMap?: { [cat: string]: RawRecord[] }) => {
    if (!isCountableExpense(row)) return;
    if (accountFilter && !accountFilter.includes(row['付款(轉出)'] || '')) return;

    const project = row['專案'] || '';
    if (projectFilter && !projectFilter.includes(project)) return;

    const cat = row['分類'] || '未分類';
    const amount = countedExpenseAmount(row, splitProjects || []);

    targetMap[cat] = (targetMap[cat] || 0) + amount;
    if (collectMap) {
      if (!collectMap[cat]) collectMap[cat] = [];
      collectMap[cat].push(row);
    }
  };

  currentRecords.forEach(row => processExpenseRow(row, currentSpentByCategory, currentCategoryRecordsMap));

  // 4. 統計歷史對照期各分類的支出
  const historyRecords = filterAndSortRecords(rawRecords, historyStartDate, historyEndDate, recordIndex);
  const historySpentByCategory: { [cat: string]: number } = {};
  historyRecords.forEach(row => processExpenseRow(row, historySpentByCategory));

  // 5. 進行異常比對
  const spikes: ExpenseSpike[] = [];

  Object.entries(currentSpentByCategory).forEach(([cat, currentSpent]) => {
    const historyTotal = historySpentByCategory[cat] || 0;
    const avgSpent = Math.round(historyTotal / 3);

    let ratio = 0;
    let status: ExpenseSpike['status'] | null = null;
    let difference = 0;

    if (avgSpent > 0) {
      ratio = currentSpent / avgSpent;
      difference = currentSpent - avgSpent;
      if (ratio >= 1.5) {
        status = 'red';
      } else if (ratio >= 1.3) {
        status = 'yellow';
      }
    } else if (currentSpent >= 1000) {
      // 歷史無消費，但本月新增支出 >= 1000
      status = 'new';
      ratio = Infinity;
      difference = currentSpent;
    }

    if (status) {
      // 找出本期該分類底下的所有交易，並轉為 TransformedRecord 格式
      const rawCatRecords = currentCategoryRecordsMap[cat] || [];
      const transformedRecords: TransformedRecord[] = rawCatRecords.flatMap(r => {
        const trans = transformRecord(r);
        if (!trans) return [];
        const tArr = Array.isArray(trans) ? trans : [trans];
        return tArr.map(t => {
          const project = r['專案'] || '';
          const factor = resolveExpenseSplitFactor(project, r['付款(轉出)'], {
            splitProjects,
          });
          if (factor !== 1) {
            return {
              ...t,
              '金額': t['金額'] * factor,
              '專案': t['專案'] ? `${t['專案']} (50%)` : '(分帳 50%)'
            };
          }
          return t;
        });
      });

      // 依交易金額大小降序排序 (在 TransformedRecord 中支出為負數，所以取絕對值進行排序)
      const topTransactions = transformedRecords
        .sort((a, b) => Math.abs(b['金額']) - Math.abs(a['金額']))
        .slice(0, 5);

      spikes.push({
        category: cat,
        currentSpent: Math.round(currentSpent),
        avgSpent: Math.round(avgSpent),
        ratio: parseFloat(ratio.toFixed(2)),
        difference: Math.round(difference),
        status,
        topTransactions
      });
    }
  });

  // 依超額金額降序排序
  return spikes.sort((a, b) => b.difference - a.difference);
};
