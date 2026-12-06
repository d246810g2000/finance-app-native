
import { RawRecord, BudgetRule, BudgetStatus, BudgetCalculationResult, BudgetGlobalConfig, FixedProjectStatus } from '../../types';
import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';
import { countedExpenseAmount } from '../ledger/expenseAccounting';
import { countExpenses, isRecordInMonth } from '../ledger/monthExpenseLedger';
import {
  buildRecordIndex,
  selectMonthRecords,
  type RecordIndex,
} from '../core/recordIndex';
import { getRawRecordDate } from '../core/rawRecord';

const BUDGET_FILE_NAME = 'budget_rules.json';
const CONFIG_FILE_NAME = 'budget_config.json';

const BUILT_IN_SPLITS_VERSION = 2;
/** 依版本補上分帳。已套用過的版本不再改，使用者關掉後會保留。 */
const BUILT_IN_SPLIT_BATCHES: { version: number; projects: string[] }[] = [
  { version: 1, projects: ['共同開銷', '住家支出'] },
  { version: 2, projects: ['裝潢家具', '房屋購置'] },
];
const BUILT_IN_SPLIT_PROJECTS = BUILT_IN_SPLIT_BATCHES.flatMap((batch) => batch.projects);

// Default configuration
const DEFAULT_CONFIG: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '共同開銷', '住家支出'],
  splitProjects: [...BUILT_IN_SPLIT_PROJECTS],
  projectGroups: { 住家支出: 'fixed' },
  builtInSplitsVersion: BUILT_IN_SPLITS_VERSION,
};

/** 舊設定補上分帳專案。只補尚未套用的版本，已關掉的不會被加回去。資本專案只分帳，不進月預算。 */
export function applyBuiltInSplitProjects(config: BudgetGlobalConfig): BudgetGlobalConfig {
  const current = config.builtInSplitsVersion ?? 0;
  if (current >= BUILT_IN_SPLITS_VERSION) return config;
  const splitProjects = [...(config.splitProjects || [])];
  for (const batch of BUILT_IN_SPLIT_BATCHES) {
    if (current >= batch.version) continue;
    for (const name of batch.projects) {
      if (!splitProjects.includes(name)) splitProjects.push(name);
    }
  }
  const includedProjects = [...(config.includedProjects || [])];
  const projectGroups = { ...config.projectGroups };
  if (current < 1) {
    if (!includedProjects.includes('住家支出')) includedProjects.push('住家支出');
    if (!projectGroups['住家支出']) projectGroups['住家支出'] = 'fixed';
  }
  return {
    ...config,
    includedProjects,
    splitProjects,
    projectGroups,
    builtInSplitsVersion: BUILT_IN_SPLITS_VERSION,
  };
}

export const loadBudgets = async (): Promise<BudgetRule[]> => {
  try {
    const parsed = await readStoredJson<unknown[]>(BUDGET_FILE_NAME);
    if (!Array.isArray(parsed)) return [];
    // 向下相容：移除舊的 group 欄位（如果有的話）
    return parsed.map((b: unknown) => {
      const rule = b as Partial<BudgetRule>;
      return {
        id: rule.id,
        category: rule.category,
        monthlyLimit: rule.monthlyLimit,
      } as BudgetRule;
    });
  } catch (e) {
    console.error('Failed to load budgets', e);
    return [];
  }
};

export const saveBudgets = async (budgets: BudgetRule[]): Promise<void> => {
  await writeStoredJson(BUDGET_FILE_NAME, budgets);
};

function stripLegacyBudgetConfigFields(
  config: BudgetGlobalConfig & { projectBudgets?: unknown; isSplitEnabled?: unknown },
): BudgetGlobalConfig {
  const { projectBudgets: _legacyProjectBudgets, isSplitEnabled: _legacySplit, ...rest } = config;
  return {
    ...rest,
    splitProjects: rest.splitProjects || [],
    includedProjects: rest.includedProjects || [],
    projectGroups: rest.projectGroups || {},
  };
}

export const loadBudgetConfig = async (): Promise<BudgetGlobalConfig> => {
  try {
    const parsed = await readStoredJson<BudgetGlobalConfig & { projectBudgets?: unknown }>(CONFIG_FILE_NAME);
    if (!parsed) return DEFAULT_CONFIG;
    const cleaned = stripLegacyBudgetConfigFields(parsed);
    const normalized = applyBuiltInSplitProjects(cleaned);
    const shouldRewrite =
      (parsed.builtInSplitsVersion ?? 0) < BUILT_IN_SPLITS_VERSION
      || 'isSplitEnabled' in parsed
      || 'projectBudgets' in parsed;
    if (shouldRewrite) {
      await saveBudgetConfig(normalized);
    }
    return normalized;
  } catch (e) {
    console.error('Failed to load budget config', e);
    return DEFAULT_CONFIG;
  }
};

export const saveBudgetConfig = async (config: BudgetGlobalConfig): Promise<void> => {
  await writeStoredJson(CONFIG_FILE_NAME, stripLegacyBudgetConfigFields(config));
};

/**
 * 判斷專案屬於哪個群組
 */
export const getProjectGroup = (project: string, config: BudgetGlobalConfig): 'fixed' | 'daily' => {
  return config.projectGroups[project] || 'daily';
};

type IncludedSpend = {
  dailyCategorySpent: Record<string, number>;
  fixedCategorySpent: Record<string, number>;
  fixedProjectSpent: Record<string, number>;
  paidFixedProjects: Set<string>;
  totalSpent: number;
  totalDailySpent: number;
  totalFixedSpent: number;
};

function collectIncludedSpend(monthRecords: RawRecord[], config: BudgetGlobalConfig): IncludedSpend {
  const dailyCategorySpent: Record<string, number> = {};
  const fixedCategorySpent: Record<string, number> = {};
  const fixedProjectSpent: Record<string, number> = {};
  const paidFixedProjects = new Set<string>();
  let totalSpent = 0;
  let totalDailySpent = 0;
  let totalFixedSpent = 0;

  countExpenses(monthRecords, config).forEach((expense) => {
    if (!expense.inBudget) return;
    const { amount, category, project } = expense;
    totalSpent += amount;
    if (expense.group === 'fixed') {
      fixedProjectSpent[project] = (fixedProjectSpent[project] || 0) + amount;
      fixedCategorySpent[category] = (fixedCategorySpent[category] || 0) + amount;
      totalFixedSpent += amount;
      paidFixedProjects.add(project);
    } else {
      dailyCategorySpent[category] = (dailyCategorySpent[category] || 0) + amount;
      totalDailySpent += amount;
    }
  });

  return {
    dailyCategorySpent,
    fixedCategorySpent,
    fixedProjectSpent,
    paidFixedProjects,
    totalSpent,
    totalDailySpent,
    totalFixedSpent,
  };
}

/**
 * 從 Periodic 字串或日期字串提取扣款日 (Day)
 */
const getDueDayFromRecord = (record: RawRecord): number | null => {
  // 優先從 Periodic 提取 (格式: Type|YYYYMMDD|...)
  if (record['Periodic'] && typeof record['Periodic'] === 'string') {
    const parts = record['Periodic'].split('|');
    if (parts.length > 1 && parts[1].length === 8) {
      const day = parseInt(parts[1].substring(6, 8), 10);
      if (!isNaN(day)) return day;
    }
  }

  // 次之從日期字串提取
  const dateStr = record['日期'];
  if (!dateStr) return null;

  if (dateStr.includes('/') || dateStr.includes('-')) {
    const parts = dateStr.includes('/') ? dateStr.split('/') : dateStr.split('-');
    if (parts.length === 3) {
      return parseInt(parts[2], 10);
    }
  } else if (dateStr.length >= 8) {
    return parseInt(dateStr.substring(6, 8), 10);
  }

  return null;
};

/** 納入預算的專案，依分類加總（含固定與日常）。健檢的跨月比較用這份。 */
export function includedCategorySpend(
  records: RawRecord[],
  targetMonth: Date,
  config: BudgetGlobalConfig,
): Record<string, number> {
  const year = targetMonth.getFullYear();
  const monthIndex = targetMonth.getMonth();
  const spend = collectIncludedSpend(
    records.filter(record => isRecordInMonth(record, year, monthIndex)),
    config,
  );
  const totals: Record<string, number> = {};
  for (const [category, amount] of Object.entries(spend.dailyCategorySpent)) {
    totals[category] = (totals[category] || 0) + amount;
  }
  for (const [category, amount] of Object.entries(spend.fixedCategorySpent)) {
    totals[category] = (totals[category] || 0) + amount;
  }
  for (const category of Object.keys(totals)) totals[category] = Math.round(totals[category]);
  return totals;
}

export const calculateBudgetStatus = (
  records: RawRecord[],
  budgets: BudgetRule[],
  targetMonth: Date,
  config: BudgetGlobalConfig,
  recordIndex?: RecordIndex,
): BudgetCalculationResult => {
  const targetYear = targetMonth.getFullYear();
  const targetMonthIndex = targetMonth.getMonth();

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === targetYear && now.getMonth() === targetMonthIndex;

  // 1. Filter records for the target month
  const monthRecords = recordIndex
    ? selectMonthRecords(recordIndex, targetMonth).map(record => record.raw)
    : records.filter(record => isRecordInMonth(record, targetYear, targetMonthIndex));

  // 2. Aggregate expenses by category AND project group
  const {
    dailyCategorySpent,
    fixedCategorySpent,
    fixedProjectSpent,
    paidFixedProjects,
    totalSpent,
    totalDailySpent,
    totalFixedSpent,
  } = collectIncludedSpend(monthRecords, config);

  // 3. Map budget rules to daily statuses
  let totalFixedBudget = 0;
  const fixedCategories = new Set<string>();

  const fixedCategoriesFromIndex = recordIndex
    ? new Set(recordIndex.normalized
      .filter(record => getProjectGroup(record.project, config) === 'fixed')
      .map(record => record.category))
    : null;

  const dailyStatuses: BudgetStatus[] = budgets.map(rule => {
    const dailySpent = Math.round(dailyCategorySpent[rule.category] || 0);
    const fixedSpent = Math.round(fixedCategorySpent[rule.category] || 0);
    
    // 如果該類別下有任何一個專案是固定支出，則整個類別的預算計入固定預算
    // 這裡我們預設使用者會把固定支出類別分開
    const hasFixedProjectInThisCategory = fixedCategoriesFromIndex
      ? fixedCategoriesFromIndex.has(rule.category)
      : records.some(r => r['分類'] === rule.category && getProjectGroup(r['專案'] || '', config) === 'fixed');
    if (hasFixedProjectInThisCategory) {
      totalFixedBudget += rule.monthlyLimit;
      fixedCategories.add(rule.category);
    }

    const effectiveLimit = Math.max(0, rule.monthlyLimit - fixedSpent);
    const remaining = effectiveLimit - dailySpent;
    const percentage = effectiveLimit > 0 ? (dailySpent / effectiveLimit) * 100 : (dailySpent > 0 ? 100 : 0);

    let status: BudgetStatus['status'] = 'safe';
    if (percentage >= 100) status = 'exceeded';
    else if (percentage >= 90) status = 'danger';
    else if (percentage >= 80) status = 'warning';

    let dailySafeSpend: number | undefined;
    if (isCurrentMonth) {
      const daysInMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();
      const currentDay = now.getDate();
      const remainingDays = Math.max(1, daysInMonth - currentDay + 1);

      if (remaining > 0) {
        dailySafeSpend = Math.round(remaining / remainingDays);
      } else {
        dailySafeSpend = 0;
      }
    }

    return {
      rule: { ...rule, monthlyLimit: effectiveLimit },
      originalLimit: rule.monthlyLimit,
      spent: dailySpent, 
      remaining, 
      percentage, 
      status, 
      dailySafeSpend,
    };
  });

  // 4. Build fixed project statuses
  const fixedProjectsInConfig = config.includedProjects.filter(p => getProjectGroup(p, config) === 'fixed');
  const fixedProjectStatuses: FixedProjectStatus[] = fixedProjectsInConfig.map(project => ({
    project,
    spent: Math.round(fixedProjectSpent[project] || 0),
  }));

  // 5. Calculate nextFixedExpense (待繳項目) — 當月／未來月／過去月皆可計算
  let nextFixedExpense: BudgetCalculationResult['nextFixedExpense'] = undefined;
  const pendingItems: { name: string; amount: number; day: number }[] = [];
  const daysInTargetMonth = new Date(targetYear, targetMonthIndex + 1, 0).getDate();

  // 歷史月份只能看「目標月底以前」的紀錄，避免未來金額改寫過去待繳估算
  const monthEndTs = new Date(targetYear, targetMonthIndex + 1, 0, 23, 59, 59, 999).getTime();

  fixedProjectsInConfig.forEach(project => {
    if (paidFixedProjects.has(project)) return;

    const projectRecords = recordIndex?.byProject.get(project);
    const lastRecord = projectRecords
      ? projectRecords
        .filter((candidate) => (candidate.dateTs || 0) <= monthEndTs)
        .reduce((latest, candidate) => (
          (candidate.dateTs || 0) > (latest?.dateTs || 0) ? candidate : latest
        ), undefined as (typeof projectRecords)[number] | undefined)?.raw
      : records
        .filter((r) => {
          if (r['專案'] !== project) return false;
          const ts = getRawRecordDate(r)?.getTime() || 0;
          return ts > 0 && ts <= monthEndTs;
        })
        .sort((a, b) => {
          const dateA = getRawRecordDate(a)?.getTime() || 0;
          const dateB = getRawRecordDate(b)?.getTime() || 0;
          return dateB - dateA;
        })[0];

    if (!lastRecord) return;
    const dueDay = getDueDayFromRecord(lastRecord);
    if (dueDay === null) return;

    const lastAmount = countedExpenseAmount(lastRecord, config.splitProjects);

    pendingItems.push({
      name: project,
      amount: Math.round(lastAmount),
      day: Math.min(dueDay, daysInTargetMonth),
    });
  });

  if (pendingItems.length > 0) {
    if (isCurrentMonth) {
      // 當月：優先找今天之後最接近的；若皆已過則選日期最小者
      const today = now.getDate();
      pendingItems.sort((a, b) => {
        const diffA = a.day >= today ? a.day - today : a.day + 31 - today;
        const diffB = b.day >= today ? b.day - today : b.day + 31 - today;
        return diffA - diffB;
      });
    } else {
      // 非當月：依扣款日由早到晚
      pendingItems.sort((a, b) => a.day - b.day);
    }

    const next = pendingItems[0];
    nextFixedExpense = {
      name: next.name,
      amount: next.amount,
      date: `${String(targetMonthIndex + 1).padStart(2, '0')}/${String(next.day).padStart(2, '0')}`,
    };
  }

  // 6. Calculate daily unbudgeted spent
  const budgetedCategories = new Set(budgets.map(b => b.category));
  let dailyUnbudgetedSpent = 0;
  for (const [cat, amount] of Object.entries(dailyCategorySpent)) {
    if (!budgetedCategories.has(cat)) {
      dailyUnbudgetedSpent += amount;
    }
  }

  const totalDailyBudget = budgets.reduce((sum, b) => sum + b.monthlyLimit, 0);

  return {
    dailyStatuses: dailyStatuses.sort((a, b) => b.percentage - a.percentage),
    dailyUnbudgetedSpent: Math.round(dailyUnbudgetedSpent),
    totalDailyBudget,
    totalDailySpent: Math.round(totalDailySpent),
    fixedProjectStatuses,
    totalFixedSpent: Math.round(totalFixedSpent),
    totalFixedBudget: Math.round(totalFixedBudget),
    nextFixedExpense,
    totalSpent: Math.round(totalSpent),
  };
};

/** Calculate several months from one normalized index (used by Android Widget). */
export const calculateBudgetStatusForMonths = (
  records: RawRecord[],
  budgets: BudgetRule[],
  targetMonths: Date[],
  config: BudgetGlobalConfig,
  recordIndex: RecordIndex = buildRecordIndex(records),
): BudgetCalculationResult[] => targetMonths.map(targetMonth => (
  calculateBudgetStatus(records, budgets, targetMonth, config, recordIndex)
));
