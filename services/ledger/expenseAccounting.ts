import type { RawRecord } from '../../types';
import { convertAmountToTwd } from '../core/parsing';
import { splitFactor } from './incomeScope';

/** 可計入預算與負擔的支出：有付款、沒有收款，且不是轉帳或代付。 */
export function isCountableExpense(row: RawRecord): boolean {
  const pay = row['付款(轉出)'];
  const recv = row['收款(轉入)'];
  const category = row['分類'] || row['主類別'] || '';
  if (!pay || recv) return false;
  if (category === 'SYSTEM' || category === '代付' || category === '轉帳') return false;
  if (category === '其他' && (row['子分類'] || '') === '代付') return false;
  return true;
}

/**
 * 每筆先四捨五入成台幣，分帳專案再乘 50%。
 * 預算進度、負擔拆分、健檢超支都用這個金額。
 * 投資股票例外：只有共享股票帳戶才折半（見 incomeScope.splitFactor）。
 */
export function countedExpenseAmount(row: RawRecord, splitProjects: readonly string[] = []): number {
  const rounded = Math.round(Math.abs(convertAmountToTwd(row['金額'], row['幣別'])));
  const project = row['專案'] || '';
  const account = row['付款(轉出)'] || '';
  return rounded * splitFactor(project, splitProjects, account);
}
