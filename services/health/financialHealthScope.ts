/**
 * 財務健檢口徑：帳戶歸屬、專案 lens、收支列準備。
 */
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS } from '../../config/constants';
import type { RawRecord, TransformedRecord } from '../../types';
import { transformRecordsForExport } from '../records/recordTransform';
import { countExpenses } from '../ledger/monthExpenseLedger';
import { incomeRule, splitFactor } from '../ledger/incomeScope';
import type { HealthOwnership, HealthScopeOptions } from './financialHealthTypes';

const PERSONAL_ACCOUNT_SET = new Set(PERSONAL_ACCOUNTS);
const SHARED_ACCOUNT_SET = new Set(SHARED_ACCOUNTS);

/** 家庭共用專案：歸共享支出，不因付款帳戶是個人帳戶就進個人。 */
const HOUSEHOLD_SHARED_PROJECTS = new Set(['共同開銷', '住家支出', '裝潢家具', '房屋購置']);

function isCapitalOrTravelProject(
  project: string,
  excludedProjects: Set<string> | null,
  excludeTravelProjects: boolean | undefined,
): boolean {
  if (excludedProjects?.has(project)) return true;
  return Boolean(excludeTravelProjects && /^\d{6}-/.test(project));
}

/** 日常與專案互斥；全部不過濾。個人範圍不含沒標專案與旅遊專案。 */
function matchesProjectLens(
  project: string,
  excludedProjects: Set<string> | null,
  scope: HealthScopeOptions,
): boolean {
  const name = project.trim();
  const travel = /^\d{6}-/.test(name);
  const untagged = name.length === 0;
  if (scope.ownership === 'personal' && scope.projectLens !== 'project' && (travel || untagged)) return false;
  const isProject = isCapitalOrTravelProject(name, excludedProjects, scope.excludeTravelProjects);
  if (scope.projectLens === 'all') return true;
  if (scope.projectLens === 'project') return isProject;
  return !isProject;
}

function isHouseholdSharedProject(project: string, splitProjects?: readonly string[]): boolean {
  const name = project.trim();
  if (!name) return false;
  if (HOUSEHOLD_SHARED_PROJECTS.has(name)) return true;
  return Boolean(splitProjects?.includes(name));
}

/**
 * 個人／共享歸屬（含家庭專案受益）。Budget／洞察必須共用此判斷，
 * 禁止只依付款帳戶清單過濾。
 */
export function matchesHealthOwnership(
  account: string,
  project: string,
  ownership: HealthOwnership,
  excludedAccounts: Set<string> | readonly string[] = [],
  splitProjects?: readonly string[],
): boolean {
  const excluded =
    excludedAccounts instanceof Set ? excludedAccounts : new Set(excludedAccounts);
  if (excluded.has(account)) return false;
  const household = isHouseholdSharedProject(project, splitProjects);
  if (ownership === 'personal') {
    if (household) return false;
    return PERSONAL_ACCOUNT_SET.has(account);
  }
  if (ownership === 'shared') {
    return household || SHARED_ACCOUNT_SET.has(account);
  }
  return true;
}

function matchesOwnership(
  account: string,
  project: string,
  ownership: HealthOwnership,
  excludedAccounts: Set<string>,
  splitProjects?: readonly string[],
): boolean {
  return matchesHealthOwnership(account, project, ownership, excludedAccounts, splitProjects);
}

/** Raw 列的帳戶欄：支出看付款、收入看收款。 */
export function rawRecordAccount(record: RawRecord): string {
  const payment = String(record['付款(轉出)'] || '').trim();
  const receipt = String(record['收款(轉入)'] || '').trim();
  return payment || receipt;
}

/**
 * 依 Health ownership／排除帳戶過濾 raw（再交給 Budget）。
 * 仍須由呼叫端套用 includedProjects；且不可再傳未過濾的 RecordIndex。
 */
export function filterRawRecordsByHealthOwnership(
  records: RawRecord[],
  scope?: HealthScopeOptions,
): RawRecord[] {
  if (!scope) return records;
  const ownership = scope.ownership ?? 'all';
  const excludedAccounts = scope.excludedAccounts ?? [];
  if (ownership === 'all' && excludedAccounts.length === 0) return records;
  return records.filter((record) =>
    matchesHealthOwnership(
      rawRecordAccount(record),
      String(record['專案'] || '').trim(),
      ownership,
      excludedAccounts,
      scope.splitProjects,
    ),
  );
}

export function isExcludedBurdenExpense(row: TransformedRecord): boolean {
  if (row['記錄類型'] !== '支出') return false;
  const main = row['主類別'] || '';
  const sub = row['子類別'] || '';
  return main === '代付' || main === '轉帳' || (main === '其他' && sub === '代付');
}

/**
 * 收支列：收入先剔除非所得（代付回款、期初、轉帳），再依 splitProjects 折半；
 * 支出由 countExpenses 處理，規則同樣來自 incomeScope.splitFactor。
 */
export function ledgerRows(records: RawRecord[], splitProjects?: string[]): TransformedRecord[] {
  const splits = splitProjects ?? [];
  const income = transformRecordsForExport(records)
    .filter((row) => row['記錄類型'] === '收入')
    .filter((row) => incomeRule(row['主類別'] || '', row['子類別'] || '').countsAsIncome)
    .map((row) => {
      const factor = splitFactor(row['專案'] || '', splits, row['帳戶'] || '');
      return factor === 1 ? row : { ...row, '金額': Math.abs(row['金額'] || 0) * factor };
    });
  const expenses = countExpenses(records, {
    splitProjects: splits,
    includedProjects: [],
    projectGroups: {},
  }).map((expense) => expense.display);
  return [...income, ...expenses];
}

/**
 * 支出金額已在月份清單算好。這裡依資產頁的帳戶範圍篩選，再套專案口徑。
 */
export function applyHealthScope(
  rows: TransformedRecord[],
  scope?: HealthScopeOptions
): TransformedRecord[] {
  if (!scope) return rows;
  const ownership = scope.ownership ?? 'all';
  const excludedAccounts = new Set(scope.excludedAccounts ?? []);
  const excludedProjects = scope.excludedProjects?.length
    ? new Set(scope.excludedProjects)
    : null;

  const out: TransformedRecord[] = [];
  for (const r of rows) {
    if (isExcludedBurdenExpense(r)) continue;
    const account = r['帳戶'] || '';
    const project = r['專案'] || '';
    if (!matchesOwnership(account, project, ownership, excludedAccounts, scope.splitProjects)) continue;
    if (!matchesProjectLens(project, excludedProjects, scope)) continue;
    out.push(r);
  }
  return out;
}

/** 將 raw 轉成收支列（略過轉帳／SYSTEM），可套用專案歸屬 */
export function getIncomeExpenseRows(
  records: RawRecord[],
  scope?: HealthScopeOptions
): TransformedRecord[] {
  if (scope?.preparedRows && scope.scopeApplied) return scope.preparedRows;
  const rows = scope?.preparedRows ?? ledgerRows(records, scope?.splitProjects);
  return applyHealthScope(rows, scope);
}

export function inferHealthScopeLabel(scope?: HealthScopeOptions): string {
  if (scope?.ownership === 'personal') return '個人';
  if (scope?.ownership === 'shared') return '共享';
  return '全部';
}
