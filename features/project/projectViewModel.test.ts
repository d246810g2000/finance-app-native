import type { RawRecord } from '../../types';
import {
  buildProjectList,
  getAutoTimelineProjectNames,
  listExpenseCategories,
} from './projectViewModel';
import type { ProjectLifecycle } from '../../services/project/projectLifecycle';

const rows: RawRecord[] = [
  {
    id: '1',
    日期: '20260301',
    金額: '100',
    幣別: 'TWD',
    分類: '餐飲食品',
    '付款(轉出)': '現金',
    專案: '正常開銷',
  },
  {
    id: '2',
    日期: '20260302',
    金額: '200',
    幣別: 'TWD',
    分類: '居家生活',
    '付款(轉出)': '現金',
    專案: '裝潢家具',
  },
  {
    id: '3',
    日期: '20260303',
    金額: '50',
    幣別: 'TWD',
    分類: '餐飲食品',
    '付款(轉出)': '現金',
    專案: '251201-東京',
  },
];

describe('projectViewModel', () => {
  it('aggregates and sorts project expenses in range', () => {
    const list = buildProjectList({
      records: rows,
      startDate: new Date(2026, 2, 1),
      endDate: new Date(2026, 2, 31),
      globalExcludeTravel: false,
      sortKey: 'expense_desc',
    });
    expect(list[0].name).toBe('裝潢家具');
    expect(list.find((item) => item.name === '正常開銷')?.totalExpense).toBe(100);
  });

  it('can exclude travel projects', () => {
    const list = buildProjectList({
      records: rows,
      startDate: new Date(2026, 2, 1),
      endDate: new Date(2026, 2, 31),
      globalExcludeTravel: true,
      sortKey: 'name_asc',
    });
    expect(list.every((item) => item.name !== '251201-東京')).toBe(true);
  });

  it('lists expense categories and auto timeline names', () => {
    expect(listExpenseCategories(rows)).toEqual(['居家生活', '餐飲食品']);
    const lifecycles = [
      { name: '正常開銷', monthSpan: 12, totalExpense: 999999, monthlySpend: [] },
      { name: '裝潢家具', monthSpan: 3, totalExpense: 120000, monthlySpend: [] },
    ] as ProjectLifecycle[];
    expect(getAutoTimelineProjectNames(lifecycles)).toEqual(['裝潢家具']);
  });
});
