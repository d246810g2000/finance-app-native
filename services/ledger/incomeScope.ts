/**
 * 收入口徑：把「有收款」的每一筆再分成所得／轉帳／代墊回款／期初餘額。
 *
 * 只靠帳戶方向（收款／付款）分不出這些語意，必須看 AndroMoney 的分類欄；
 * 但分類只當「語意標籤」，金額與期間一律由 App 自己的轉換層決定。
 *
 * 三個旗標刻意分開，因為它們回答不同問題：
 * - countsAsIncome：算不算所得（首頁、健檢、AI 的收入）
 * - recurring：算不算經常性（儲蓄率分母、月平均）
 * - cashIn：算不算現金流入（現金流頁、帳戶餘額）
 */
import { SHARED_ACCOUNTS } from '../../config/constants';
import { isTravelProjectName } from '../project/projectDefinitions';

export type IncomeKind =
  | 'salary'
  | 'bonus'
  | 'side'
  | 'gift'
  | 'dividend'
  | 'interest'
  | 'rebate'
  | 'realizedGain'
  | 'stockGrant'
  | 'insuranceClaim'
  | 'householdTransfer'
  | 'reimbursement'
  | 'openingBalance'
  | 'transfer'
  | 'other';

export interface IncomeRule {
  /** 算不算所得。 */
  countsAsIncome: boolean;
  /** 算不算經常性收入；一次性獎金、紅包、價差、理賠都是 false。 */
  recurring: boolean;
  /** 算不算現金流入；配股沒有現金進來，所以是 false。 */
  cashIn: boolean;
}

export const INCOME_RULES: Record<IncomeKind, IncomeRule> = {
  salary: { countsAsIncome: true, recurring: true, cashIn: true },
  bonus: { countsAsIncome: true, recurring: false, cashIn: true },
  side: { countsAsIncome: true, recurring: true, cashIn: true },
  gift: { countsAsIncome: true, recurring: false, cashIn: true },
  dividend: { countsAsIncome: true, recurring: true, cashIn: true },
  interest: { countsAsIncome: true, recurring: true, cashIn: true },
  rebate: { countsAsIncome: true, recurring: true, cashIn: true },
  realizedGain: { countsAsIncome: true, recurring: false, cashIn: true },
  stockGrant: { countsAsIncome: true, recurring: false, cashIn: false },
  insuranceClaim: { countsAsIncome: true, recurring: false, cashIn: true },
  householdTransfer: { countsAsIncome: true, recurring: true, cashIn: true },
  reimbursement: { countsAsIncome: false, recurring: false, cashIn: true },
  openingBalance: { countsAsIncome: false, recurring: false, cashIn: true },
  transfer: { countsAsIncome: false, recurring: false, cashIn: true },
  other: { countsAsIncome: true, recurring: false, cashIn: true },
};

/** AndroMoney 中文分類 → 收入種類。未知一律當 other（寬鬆，不算一次性）。 */
export function classifyIncome(mainCategory: string, subCategory: string): IncomeKind {
  const main = (mainCategory || '').trim();
  const sub = (subCategory || '').trim();

  if (main === '小伊轉帳') return 'householdTransfer';
  if (main === '代付') return 'reimbursement';
  if (main === '其他' && sub === '代付') return 'reimbursement';
  if (main === '轉帳') return 'transfer';
  if (main === '保險理賠') return 'insuranceClaim';

  if (main === '投資收入') {
    if (sub === '股票') return 'realizedGain';
    if (sub === '公司配股') return 'stockGrant';
    if (sub === '股息') return 'dividend';
    if (sub === '利息') return 'interest';
    if (sub === '回饋') return 'rebate';
    return 'other';
  }

  if (main === '一般收入') {
    if (sub === '公司薪資') return 'salary';
    if (sub === '獎金與分紅') return 'bonus';
    if (sub === '兼差' || sub === '打工') return 'side';
    if (sub === '紅包' || sub === '零用錢') return 'gift';
    if (sub === '初始設定') return 'openingBalance';
    return 'other';
  }

  return 'other';
}

export function incomeRule(mainCategory: string, subCategory: string): IncomeRule & { kind: IncomeKind } {
  const kind = classifyIncome(mainCategory, subCategory);
  return { kind, ...INCOME_RULES[kind] };
}

/** 代墊回款：支出側已經排除，收入側必須同時排除，否則儲蓄率會被墊高。 */
export function isReimbursementCategory(mainCategory: string, subCategory: string): boolean {
  const main = (mainCategory || '').trim();
  const sub = (subCategory || '').trim();
  return main === '代付' || (main === '其他' && sub === '代付');
}

/** 投資股票是唯一橫跨個人戶與共享戶的專案，因此用帳戶歸屬判斷是否折半。 */
export function isSharedAccount(account: string): boolean {
  const name = (account || '').trim();
  return name !== '' && SHARED_ACCOUNTS.includes(name);
}

/**
 * 折半規則：以專案設定為主；投資股票額外依帳戶（錢進共享帳戶才折半）。
 * 收入與支出都要用同一個函式，避免只折一邊。
 */
export function splitFactor(
  project: string,
  splitProjects: readonly string[] = [],
  account = '',
): 1 | 0.5 {
  const name = (project || '').trim();
  if (name === '') return 1;
  // 旅遊一律全額；即使舊設定的 splitProjects 誤含旅遊專案也不折半。
  if (isTravelProjectName(name)) return 1;
  if (splitProjects.includes(name)) return 0.5;
  if (name === '投資股票' && isSharedAccount(account)) return 0.5;
  return 1;
}
