import type { RawRecord, BudgetGlobalConfig } from '../../types';
import type { RecordIndex } from '../../services/core/recordIndex';
import { filterAndSortRecords } from '../../services/ledger/aggregationService';
import { transformRecordsForExport } from '../../services/records/recordTransform';
import {
  computeProjectLifecycles,
  type ProjectLifecycle,
} from '../../services/project/projectLifecycle';
import { TRAVEL_PROJECT_REGEX } from '../../services/travel/travelAggregate';

/** 自動預設時間軸：排除日常專案，避免一進來被佔滿 */
const AUTO_EXCLUDE_NAMES = new Set(['正常開銷', '共同開銷']);

export function getAutoTimelineProjectNames(lifecycles: ProjectLifecycle[]): string[] {
  return lifecycles
    .filter((lifecycle) => (
      lifecycle.monthSpan >= 2
      && lifecycle.totalExpense >= 50000
      && !AUTO_EXCLUDE_NAMES.has(lifecycle.name)
    ))
    .slice(0, 6)
    .map((lifecycle) => lifecycle.name);
}

export type ProjectSortKey =
  | 'expense_desc'
  | 'expense_asc'
  | 'count_desc'
  | 'count_asc'
  | 'avg_desc'
  | 'avg_asc'
  | 'name_asc'
  | 'name_desc';

export interface ProjectListItem {
  name: string;
  totalExpense: number;
  recordCount: number;
  avgPerRecord: number;
}

/** 篩選結束日不超過今天，避免顯示未來排程 */
export function clampProjectRangeEnd(end: Date, now = new Date()): Date {
  const today = new Date(now);
  today.setHours(23, 59, 59, 999);
  return end.getTime() > today.getTime() ? today : end;
}

export function buildProjectList(
  input: {
    records: RawRecord[];
    recordIndex?: RecordIndex;
    startDate: Date;
    endDate: Date;
    globalExcludeTravel: boolean;
    sortKey: ProjectSortKey;
  },
): ProjectListItem[] {
  const filtered = filterAndSortRecords(
    input.records,
    input.startDate,
    clampProjectRangeEnd(input.endDate),
    input.recordIndex,
  );
  const transformed = transformRecordsForExport(filtered);
  const projectStats: { [key: string]: { count: number; expense: number } } = {};

  transformed.forEach((row) => {
    if (row['記錄類型'] !== '支出' || !row['專案']) return;
    if (input.globalExcludeTravel && TRAVEL_PROJECT_REGEX.test(row['專案'])) return;
    const name = row['專案'];
    if (!projectStats[name]) projectStats[name] = { count: 0, expense: 0 };
    projectStats[name].expense += Math.abs(row['金額']);
    projectStats[name].count += 1;
  });

  const arr = Object.entries(projectStats).map(([name, stats]) => ({
    name,
    totalExpense: Math.round(stats.expense),
    recordCount: stats.count,
    avgPerRecord: Math.round(stats.expense / stats.count),
  }));

  return arr.sort((a, b) => {
    switch (input.sortKey) {
      case 'expense_desc': return b.totalExpense - a.totalExpense;
      case 'expense_asc': return a.totalExpense - b.totalExpense;
      case 'count_desc': return b.recordCount - a.recordCount;
      case 'count_asc': return a.recordCount - b.recordCount;
      case 'avg_desc': return b.avgPerRecord - a.avgPerRecord;
      case 'avg_asc': return a.avgPerRecord - b.avgPerRecord;
      case 'name_asc': return a.name.localeCompare(b.name);
      case 'name_desc': return b.name.localeCompare(a.name);
      default: return b.totalExpense - a.totalExpense;
    }
  });
}

export function buildTimelineProjects(
  lifecycles: ProjectLifecycle[],
  timelineProjects: BudgetGlobalConfig['timelineProjects'],
): ProjectLifecycle[] {
  const byName: { [k: string]: ProjectLifecycle } = {};
  lifecycles.forEach((lifecycle) => { byName[lifecycle.name] = lifecycle; });

  const names = timelineProjects != null
    ? timelineProjects
    : getAutoTimelineProjectNames(lifecycles);

  const list = names
    .map((name) => byName[name])
    .filter((lifecycle): lifecycle is ProjectLifecycle => !!lifecycle);

  let latestMonth = '';
  list.forEach((lifecycle) => {
    lifecycle.monthlySpend.forEach((month) => {
      if (month.month > latestMonth) latestMonth = month.month;
    });
  });

  const spendInLatest = (lifecycle: ProjectLifecycle) =>
    latestMonth
      ? lifecycle.monthlySpend.find((month) => month.month === latestMonth)?.amount ?? 0
      : 0;

  return [...list].sort((a, b) => {
    const diff = spendInLatest(b) - spendInLatest(a);
    if (diff !== 0) return diff;
    return b.totalExpense - a.totalExpense;
  });
}

export function listExpenseCategories(records: RawRecord[]): string[] {
  const cats = new Set<string>();
  records.forEach((record) => {
    if (
      record['付款(轉出)']
      && !record['收款(轉入)']
      && record['分類']
      && record['分類'] !== 'SYSTEM'
      && record['分類'] !== '代付'
    ) {
      cats.add(record['分類']);
    }
  });
  return Array.from(cats).sort();
}

export function buildProjectPeriodDetail(
  records: RawRecord[],
  projectName: string,
  startDate: Date,
  endDate: Date,
  recordIndex?: RecordIndex,
) {
  const filtered = filterAndSortRecords(
    records,
    startDate,
    clampProjectRangeEnd(endDate),
    recordIndex,
  );
  return transformRecordsForExport(filtered).filter(
    (row) => row['專案'] === projectName && row['記錄類型'] === '支出',
  );
}

export { computeProjectLifecycles };
