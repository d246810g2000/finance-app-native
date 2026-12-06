import {
  createDefaultSearchFilters,
  formatSearchDateInput,
  pickerTitleFor,
  pickerOptionsFor,
  hasNarrowingSearchFilters,
} from './searchViewModel';
import type { SearchMetadata } from '../../context/FinanceContext';

const meta: SearchMetadata = {
  categories: ['餐飲', '交通'],
  accounts: ['現金'],
  projects: ['正常開銷'],
  minDate: new Date(2026, 0, 1),
  maxDate: new Date(2026, 11, 31),
};

describe('searchViewModel', () => {
  it('createDefaultSearchFilters uses metadata date bounds', () => {
    const filters = createDefaultSearchFilters(meta);
    expect(filters.startDate).toBe(meta.minDate);
    expect(filters.endDate).toBe(meta.maxDate);
    expect(filters.keyword).toBe('');
  });

  it('formatSearchDateInput and picker helpers', () => {
    expect(formatSearchDateInput(null)).toBe('請選擇日期');
    expect(formatSearchDateInput(new Date(2026, 6, 5))).toBe('2026-07-05');
    expect(pickerTitleFor('account')).toBe('選擇帳戶');
    expect(pickerOptionsFor(meta, 'category')).toEqual(['餐飲', '交通']);
    expect(pickerOptionsFor(meta, null)).toEqual([]);
  });

  it('hasNarrowingSearchFilters', () => {
    const base = createDefaultSearchFilters(meta);
    expect(hasNarrowingSearchFilters(base)).toBe(false);
    expect(hasNarrowingSearchFilters({ ...base, keyword: '咖啡' })).toBe(true);
    expect(hasNarrowingSearchFilters({ ...base, minAmount: 100 })).toBe(true);
  });
});
