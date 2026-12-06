import type { SearchFilters } from '../../context/FinanceUIContext';
import type { SearchMetadata } from '../../context/FinanceContext';

export type SearchPickerType = 'category' | 'account' | 'project' | 'date';

export function createDefaultSearchFilters(metadata: SearchMetadata): SearchFilters {
  return {
    keyword: '',
    category: '',
    startDate: metadata.minDate,
    endDate: metadata.maxDate,
    account: '',
    project: '',
    minAmount: null,
    maxAmount: null,
  };
}

export function formatSearchDateInput(date: Date | null): string {
  if (!date) return '請選擇日期';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function pickerTitleFor(type: SearchPickerType | null): string {
  switch (type) {
    case 'category':
      return '選擇類別';
    case 'account':
      return '選擇帳戶';
    case 'project':
      return '選擇專案';
    case 'date':
      return '選擇日期';
    default:
      return '';
  }
}

export function pickerOptionsFor(
  metadata: SearchMetadata,
  type: Exclude<SearchPickerType, 'date'> | null,
): string[] {
  if (type === 'category') return metadata.categories;
  if (type === 'account') return metadata.accounts;
  if (type === 'project') return metadata.projects;
  return [];
}

/** 是否有相對預設值的有效篩選（關鍵字／維度／金額） */
export function hasNarrowingSearchFilters(filters: SearchFilters): boolean {
  return Boolean(
    filters.keyword ||
      filters.category ||
      filters.account ||
      filters.project ||
      filters.minAmount != null ||
      filters.maxAmount != null,
  );
}
