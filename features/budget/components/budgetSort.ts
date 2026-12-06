import { BudgetStatus } from '../../../types';

export type BudgetSortKey =
    | 'spent_desc'
    | 'spent_asc'
    | 'limit_desc'
    | 'limit_asc'
    | 'pct_desc'
    | 'pct_asc'
    | 'remaining_desc'
    | 'remaining_asc'
    | 'name_asc'
    | 'name_desc';

export const BUDGET_SORT_OPTIONS: { key: string; label: string }[] = [
    { key: 'pct', label: '使用率' },
    { key: 'spent', label: '已支出' },
    { key: 'remaining', label: '剩餘' },
    { key: 'limit', label: '預算額' },
    { key: 'name', label: '名稱' },
];

export function sortBudgetStatuses(statuses: BudgetStatus[], sortKey: BudgetSortKey): BudgetStatus[] {
    return [...statuses].sort((a, b) => {
        switch (sortKey) {
            case 'spent_desc': return b.spent - a.spent;
            case 'spent_asc': return a.spent - b.spent;
            case 'limit_desc': return b.rule.monthlyLimit - a.rule.monthlyLimit;
            case 'limit_asc': return a.rule.monthlyLimit - b.rule.monthlyLimit;
            case 'pct_desc': return (b.spent / (b.rule.monthlyLimit || 1)) - (a.spent / (a.rule.monthlyLimit || 1));
            case 'pct_asc': return (a.spent / (a.rule.monthlyLimit || 1)) - (b.spent / (b.rule.monthlyLimit || 1));
            case 'remaining_desc': return (b.rule.monthlyLimit - b.spent) - (a.rule.monthlyLimit - a.spent);
            case 'remaining_asc': return (a.rule.monthlyLimit - a.spent) - (b.rule.monthlyLimit - b.spent);
            case 'name_asc': return a.rule.category.localeCompare(b.rule.category);
            case 'name_desc': return b.rule.category.localeCompare(a.rule.category);
            default: return 0;
        }
    });
}