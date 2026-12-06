import type { BudgetGlobalConfig, RawRecord, TransformedRecord } from '../types';
import { countedExpenseAmount, isCountableExpense } from './expenseAccounting';
import { transformRecord } from './recordTransform';
import { projectBenefitSide } from './projectDefinitions';

export type ExpenseLedgerConfig = Pick<BudgetGlobalConfig, 'splitProjects' | 'includedProjects' | 'projectGroups'>;

export type ExpenseSide = 'personal' | 'shared' | 'untagged' | 'other';

/** 個人計正常開銷與投資股票；分帳專案是共享；沒標專案獨立出來。其餘具名專案留給專案頁與旅遊。 */
export function expenseSide(project: string, splitProjects: readonly string[] = []): ExpenseSide {
  const name = project.trim();
  if (!name) return 'untagged';
  if (splitProjects.includes(name)) return 'shared';
  if (projectBenefitSide(name) === 'personal') return 'personal';
  return 'other';
}

/** 一筆已算好的支出。金額是正的台幣，分帳專案已乘 50%。 */
export type CountedExpense = {
  source: RawRecord;
  display: TransformedRecord;
  amount: number;
  project: string;
  category: string;
  side: ExpenseSide;
  inBudget: boolean;
  group: 'fixed' | 'daily';
};

const emptyConfig: ExpenseLedgerConfig = {
  splitProjects: [],
  includedProjects: [],
  projectGroups: {},
};

export function isRecordInMonth(record: RawRecord, year: number, monthIndex: number): boolean {
  if (record.parsedDate) {
    return record.parsedDate.getFullYear() === year && record.parsedDate.getMonth() === monthIndex;
  }
  const dateStr = record['日期'];
  if (!dateStr || typeof dateStr !== 'string') return false;
  if (dateStr.includes('/') || dateStr.includes('-')) {
    const parts = dateStr.includes('/') ? dateStr.split('/') : dateStr.split('-');
    if (parts.length !== 3) return false;
    return parseInt(parts[0], 10) === year && parseInt(parts[1], 10) - 1 === monthIndex;
  }
  if (dateStr.length >= 8) {
    return parseInt(dateStr.substring(0, 4), 10) === year
      && parseInt(dateStr.substring(4, 6), 10) - 1 === monthIndex;
  }
  return false;
}

function expenseDisplay(row: RawRecord, amount: number): TransformedRecord | null {
  const transformed = transformRecord(row);
  const record = Array.isArray(transformed) ? transformed.find((item) => item['記錄類型'] === '支出') : transformed;
  if (!record || record['記錄類型'] !== '支出') return null;
  return { ...record, '金額': -Math.abs(amount) };
}

/** 單筆支出。代付、轉帳回傳 null。 */
export function countExpense(row: RawRecord, config: ExpenseLedgerConfig = emptyConfig): CountedExpense | null {
  if (!isCountableExpense(row)) return null;
  const project = row['專案'] || '';
  const amount = countedExpenseAmount(row, config.splitProjects || []);
  const display = expenseDisplay(row, amount);
  if (!display) return null;
  return {
    source: row,
    display,
    amount,
    project,
    category: row['分類'] || row['主類別'] || '',
    side: expenseSide(project, config.splitProjects || []),
    inBudget: (config.includedProjects || []).includes(project),
    group: config.projectGroups?.[project] || 'daily',
  };
}

export function countExpenses(records: RawRecord[], config: ExpenseLedgerConfig = emptyConfig): CountedExpense[] {
  const out: CountedExpense[] = [];
  for (const record of records) {
    const counted = countExpense(record, config);
    if (counted) out.push(counted);
  }
  return out;
}

export function expensesInMonth(
  records: RawRecord[],
  month: Date,
  config: ExpenseLedgerConfig = emptyConfig,
): CountedExpense[] {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  return countExpenses(
    records.filter((record) => isRecordInMonth(record, year, monthIndex)),
    config,
  );
}

/** 明細上標出共同份額已經是 50%，沒標專案的列標成無專案。 */
export function presentCountedExpense(expense: CountedExpense): TransformedRecord {
  if (expense.side === 'untagged') {
    return { ...expense.display, '專案': '(無專案)' };
  }
  if (expense.side !== 'shared') return expense.display;
  const project = expense.display['專案'];
  return {
    ...expense.display,
    '專案': project ? `${project} (50%)` : '(分帳 50%)',
  };
}
