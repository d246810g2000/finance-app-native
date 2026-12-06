import type { TransformedRecord } from '../../types';
import type { SearchFilters } from '../../context/FinanceUIContext';
import { zeroPadDate, parseFormattedDate, getStartOfWeek } from '../../utils/dateUtils';
import type { RecordsListRow, RecordsViewMode } from './components/recordListTypes';

export type RecordsSortKey = '日期' | '主類別' | '金額';
export type RecordsSortDirection = 'asc' | 'desc';

export interface RecordsSortConfig {
  key: RecordsSortKey;
  direction: RecordsSortDirection;
}

export interface RecordsDateRange {
  rangeStart: Date;
  rangeEnd: Date;
  dateLabel: string;
}

const WEEK_DAYS = ['日', '一', '二', '三', '四', '五', '六'] as const;

/** 依檢視模式計算日期範圍與標題 */
export function buildRecordsDateRange(
  viewMode: RecordsViewMode,
  currentDate: Date,
): RecordsDateRange {
  const y = currentDate.getFullYear();
  const m = currentDate.getMonth();
  const d = currentDate.getDate();
  let start: Date;
  let end: Date;
  let label = '';

  switch (viewMode) {
    case 'day': {
      start = new Date(y, m, d);
      end = new Date(y, m, d);
      const weekDay = WEEK_DAYS[currentDate.getDay()];
      label = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')} (${weekDay})`;
      break;
    }
    case 'week': {
      start = getStartOfWeek(currentDate);
      start.setHours(0, 0, 0, 0);
      end = new Date(start);
      end.setDate(start.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      label = `${start.getMonth() + 1}/${start.getDate()} - ${end.getMonth() + 1}/${end.getDate()}`;
      break;
    }
    case 'month': {
      start = new Date(y, m, 1);
      end = new Date(y, m + 1, 0);
      label = `${y}年 ${m + 1}月`;
      break;
    }
    case 'year': {
      start = new Date(y, 0, 1);
      end = new Date(y, 11, 31);
      label = `${y}年`;
      break;
    }
  }

  return { rangeStart: start, rangeEnd: end, dateLabel: label };
}

/** 前後導航：依 viewMode 平移 currentDate */
export function shiftRecordsDate(
  currentDate: Date,
  viewMode: RecordsViewMode,
  direction: -1 | 1,
): Date {
  const next = new Date(currentDate);
  switch (viewMode) {
    case 'day':
      next.setDate(next.getDate() + direction);
      break;
    case 'week':
      next.setDate(next.getDate() + direction * 7);
      break;
    case 'month':
      next.setMonth(next.getMonth() + direction);
      break;
    case 'year':
      next.setFullYear(next.getFullYear() + direction);
      break;
  }
  return next;
}

export function filterAndSortRecordsList(
  allData: TransformedRecord[],
  input: {
    searchFilters: SearchFilters | null;
    rangeStart: Date;
    rangeEnd: Date;
    sortConfig: RecordsSortConfig;
  },
): TransformedRecord[] {
  let data = [...allData];
  const { searchFilters, rangeStart, rangeEnd, sortConfig } = input;

  if (searchFilters) {
    if (searchFilters.keyword) {
      const k = searchFilters.keyword.toLowerCase();
      data = data.filter(
        (item) =>
          (item['商家'] && item['商家'].toLowerCase().includes(k)) ||
          (item['描述'] && item['描述'].toLowerCase().includes(k)) ||
          (item['主類別'] && item['主類別'].toLowerCase().includes(k)) ||
          (item['子類別'] && item['子類別'].toLowerCase().includes(k)),
      );
    }
    if (searchFilters.category) {
      data = data.filter((item) => item['主類別'] === searchFilters.category);
    }
    if (searchFilters.account) {
      data = data.filter((item) => item['帳戶'] === searchFilters.account);
    }
    if (searchFilters.project) {
      data = data.filter((item) => item['專案'] === searchFilters.project);
    }
    if (searchFilters.startDate) {
      const s = new Date(searchFilters.startDate);
      s.setHours(0, 0, 0, 0);
      data = data.filter((item) => parseFormattedDate(item['日期']).getTime() >= s.getTime());
    }
    if (searchFilters.endDate) {
      const e = new Date(searchFilters.endDate);
      e.setHours(23, 59, 59, 999);
      data = data.filter((item) => parseFormattedDate(item['日期']).getTime() <= e.getTime());
    }
    if (searchFilters.minAmount !== null) {
      data = data.filter((item) => Math.abs(item['金額']) >= searchFilters.minAmount!);
    }
    if (searchFilters.maxAmount !== null) {
      data = data.filter((item) => Math.abs(item['金額']) <= searchFilters.maxAmount!);
    }
  } else {
    const s = new Date(rangeStart);
    s.setHours(0, 0, 0, 0);
    const e = new Date(rangeEnd);
    e.setHours(23, 59, 59, 999);

    data = data.filter((item) => {
      const d = parseFormattedDate(item['日期']);
      if (isNaN(d.getTime())) return false;
      const ts = d.getTime();
      return ts >= s.getTime() && ts <= e.getTime();
    });
  }

  data.sort((a, b) => {
    let aValue: string | number = a[sortConfig.key];
    let bValue: string | number = b[sortConfig.key];
    if (sortConfig.key === '金額') {
      aValue = Number(aValue);
      bValue = Number(bValue);
    } else if (sortConfig.key === '日期') {
      aValue = zeroPadDate(String(aValue));
      bValue = zeroPadDate(String(bValue));
    }
    if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
    if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
    return 0;
  });

  return data;
}

export function computeRecordsStats(filteredData: TransformedRecord[]): {
  income: number;
  expense: number;
  balance: number;
} {
  let income = 0;
  let expense = 0;
  filteredData.forEach((r) => {
    const amt = Math.abs(r['金額']);
    if (r['記錄類型'] === '收入') income += amt;
    if (r['記錄類型'] === '支出') expense += amt;
  });
  return { income, expense, balance: income - expense };
}

export interface RecordsSection {
  title: string;
  data: TransformedRecord[];
}

/** 合併轉出／轉入為轉帳，並依日期分組（非日期排序時單一段） */
export function buildRecordsSections(
  filteredData: TransformedRecord[],
  sortConfig: RecordsSortConfig,
): RecordsSection[] {
  const mergedData: TransformedRecord[] = [];
  const transferOutMap = new Map<string, TransformedRecord>();
  const transferInMap = new Map<string, TransformedRecord>();
  const processedTransferBaseIds = new Set<string>();

  filteredData.forEach((item) => {
    const id = item.id || '';
    if (id.endsWith('-out') && item['記錄類型'] === '轉出') {
      transferOutMap.set(id.replace(/-out$/, ''), item);
    } else if (id.endsWith('-in') && item['記錄類型'] === '轉入') {
      transferInMap.set(id.replace(/-in$/, ''), item);
    } else {
      mergedData.push(item);
    }
  });

  transferOutMap.forEach((outRecord, baseId) => {
    const inRecord = transferInMap.get(baseId);
    if (inRecord) {
      const merged: TransformedRecord = {
        ...outRecord,
        id: baseId,
        '記錄類型': '轉帳',
        '主類別': '轉帳',
        '金額': Math.abs(outRecord['金額']),
        '帳戶': outRecord['帳戶'],
        '描述': inRecord['帳戶'],
      };
      mergedData.push(merged);
      processedTransferBaseIds.add(baseId);
    } else {
      mergedData.push(outRecord);
    }
  });

  transferInMap.forEach((inRecord, baseId) => {
    if (!processedTransferBaseIds.has(baseId)) {
      mergedData.push(inRecord);
    }
  });

  if (sortConfig.key !== '日期') {
    return [{ title: '', data: mergedData }];
  }

  const groups: { [key: string]: TransformedRecord[] } = {};
  mergedData.forEach((item) => {
    const dateStr = item['日期'] || '未知';
    if (!groups[dateStr]) groups[dateStr] = [];
    groups[dateStr].push(item);
  });

  const sortedKeys = Object.keys(groups).sort((a, b) =>
    sortConfig.direction === 'desc' ? b.localeCompare(a) : a.localeCompare(b),
  );

  return sortedKeys.map((key) => ({
    title: key,
    data: groups[key],
  }));
}

export function flattenRecordsSections(sections: RecordsSection[]): RecordsListRow[] {
  const rows: RecordsListRow[] = [];
  sections.forEach((section) => {
    if (section.title) {
      rows.push({ kind: 'header', key: `h-${section.title}`, title: section.title });
    }
    section.data.forEach((item, i) => {
      rows.push({ kind: 'record', key: item.id || `r-${section.title}-${i}`, item });
    });
  });
  return rows;
}
