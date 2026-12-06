import type { TransformedRecord } from '../../types';
import {
  buildRecordsDateRange,
  shiftRecordsDate,
  filterAndSortRecordsList,
  computeRecordsStats,
  buildRecordsSections,
  flattenRecordsSections,
} from './recordsViewModel';

const base: TransformedRecord = {
  id: '1',
  '帳戶': '現金',
  '幣種': 'TWD',
  '記錄類型': '支出',
  '主類別': '餐飲',
  '子類別': '午餐',
  '金額': -120,
  '手續費': 0,
  '折扣': 0,
  '名稱': '',
  '商家': '便當店',
  '日期': '2026-07-15',
  '時間': '12:00',
  '專案': '正常開銷',
  '描述': '',
  '標籤': '',
  '對象': '',
};

function tr(overrides: Partial<TransformedRecord>): TransformedRecord {
  return { ...base, ...overrides };
}

describe('recordsViewModel', () => {
  it('buildRecordsDateRange labels day / month / year', () => {
    const day = buildRecordsDateRange('day', new Date(2026, 6, 15));
    expect(day.dateLabel).toMatch(/^2026-07-15/);
    expect(day.rangeStart.getDate()).toBe(15);

    const month = buildRecordsDateRange('month', new Date(2026, 6, 15));
    expect(month.dateLabel).toBe('2026年 7月');
    expect(month.rangeStart.getDate()).toBe(1);

    const year = buildRecordsDateRange('year', new Date(2026, 6, 15));
    expect(year.dateLabel).toBe('2026年');
    expect(year.rangeEnd.getMonth()).toBe(11);
  });

  it('shiftRecordsDate moves by view mode', () => {
    const d = new Date(2026, 6, 15);
    expect(shiftRecordsDate(d, 'day', 1).getDate()).toBe(16);
    expect(shiftRecordsDate(d, 'month', -1).getMonth()).toBe(5);
    expect(shiftRecordsDate(d, 'year', 1).getFullYear()).toBe(2027);
  });

  it('filterAndSortRecordsList filters by range and keyword', () => {
    const data = [
      tr({ id: 'a', '日期': '2026-07-10', '商家': '咖啡', '金額': -50 }),
      tr({ id: 'b', '日期': '2026-07-20', '商家': '書店', '金額': -200 }),
      tr({ id: 'c', '日期': '2026-08-01', '商家': '咖啡', '金額': -80 }),
    ];
    const ranged = filterAndSortRecordsList(data, {
      searchFilters: null,
      rangeStart: new Date(2026, 6, 1),
      rangeEnd: new Date(2026, 6, 31),
      sortConfig: { key: '日期', direction: 'asc' },
    });
    expect(ranged.map((r) => r.id)).toEqual(['a', 'b']);

    const searched = filterAndSortRecordsList(data, {
      searchFilters: {
        keyword: '咖啡',
        category: '',
        startDate: null,
        endDate: null,
        account: '',
        project: '',
        minAmount: null,
        maxAmount: null,
      },
      rangeStart: new Date(2026, 0, 1),
      rangeEnd: new Date(2026, 11, 31),
      sortConfig: { key: '金額', direction: 'desc' },
    });
    // 金額排序用 signed Number（與畫面一致）；-50 > -80 → a 在前
    expect(searched.map((r) => r.id)).toEqual(['a', 'c']);
  });

  it('computeRecordsStats and transfer merge', () => {
    const stats = computeRecordsStats([
      tr({ '記錄類型': '收入', '金額': 1000 }),
      tr({ '記錄類型': '支出', '金額': -300 }),
    ]);
    expect(stats).toEqual({ income: 1000, expense: 300, balance: 700 });

    const sections = buildRecordsSections(
      [
        tr({
          id: 't1-out',
          '記錄類型': '轉出',
          '帳戶': '現金',
          '金額': -500,
          '日期': '2026-07-15',
        }),
        tr({
          id: 't1-in',
          '記錄類型': '轉入',
          '帳戶': '銀行',
          '金額': 500,
          '日期': '2026-07-15',
        }),
      ],
      { key: '日期', direction: 'desc' },
    );
    expect(sections).toHaveLength(1);
    expect(sections[0].data).toHaveLength(1);
    expect(sections[0].data[0]['記錄類型']).toBe('轉帳');
    expect(sections[0].data[0]['描述']).toBe('銀行');

    const rows = flattenRecordsSections(sections);
    expect(rows[0].kind).toBe('header');
    expect(rows[1].kind).toBe('record');
  });
});
