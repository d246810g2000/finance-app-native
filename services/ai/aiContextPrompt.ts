/** Prompt 裁切、序列化與摘要。 */
import type { AssistantContext } from './aiContextTypes';

export type AssistantContextProfile = 'full' | 'compact' | 'minimal';

const PROFILE_LIMITS: Record<AssistantContextProfile, {
    monthly: number;
    recentMonths: number;
    recentCategories: number;
    categoryChanges: number;
    expenseCategories: number;
    incomeSources: number;
    projects: number;
    merchants: number;
    accounts: number;
    holdings: number;
    recurring: number;
    budgetItems: number;
}> = {
    full: {
        monthly: 12,
        recentMonths: 2,
        recentCategories: 6,
        categoryChanges: 6,
        expenseCategories: 8,
        incomeSources: 5,
        projects: 8,
        merchants: 5,
        accounts: 6,
        holdings: 6,
        recurring: 5,
        budgetItems: 4,
    },
    compact: {
        monthly: 6,
        recentMonths: 2,
        recentCategories: 5,
        categoryChanges: 6,
        expenseCategories: 6,
        incomeSources: 4,
        projects: 5,
        merchants: 4,
        accounts: 5,
        holdings: 4,
        recurring: 4,
        budgetItems: 3,
    },
    minimal: {
        monthly: 4,
        recentMonths: 1,
        recentCategories: 4,
        categoryChanges: 4,
        expenseCategories: 5,
        incomeSources: 3,
        projects: 4,
        merchants: 3,
        accounts: 4,
        holdings: 3,
        recurring: 3,
        budgetItems: 2,
    },
};

function take<T>(items: readonly T[], limit: number): T[] {
    return items.slice(0, Math.max(0, limit));
}

/** 截掉的分類要併回 other，避免 current／previous 對不起來。 */
function trimCategoryChanges(
    changes: NonNullable<AssistantContext['categoryChanges']>,
    limit: number,
): AssistantContext['categoryChanges'] {
    const kept = changes.changes.slice(0, Math.max(0, limit));
    const rest = changes.changes.slice(Math.max(0, limit));
    const extraCurrent = rest.reduce((sum, item) => sum + item.current, 0);
    const extraPrevious = rest.reduce((sum, item) => sum + item.previous, 0);
    return {
        ...changes,
        changes: kept,
        other: {
            current: changes.other.current + extraCurrent,
            previous: changes.other.previous + extraPrevious,
            delta: changes.other.delta + extraCurrent - extraPrevious,
        },
    };
}

/** 依模型額度裁切 context；prompt 不需要完整 13 個月與所有榜單。 */
export function buildPromptContext(
    context: AssistantContext,
    profile: AssistantContextProfile = 'full',
) {
    const limits = PROFILE_LIMITS[profile];
    const recentMonthlyCategories = context.recentMonthlyCategories
        .slice(-limits.recentMonths)
        .map(month => {
            const categories = take(month.categories, limits.recentCategories);
            const keptAmount = categories.reduce((sum, item) => sum + item.amount, 0);
            return {
                ...month,
                categories,
                otherAmount: Math.max(0, month.totalExpense - keptAmount),
            };
        });

    return {
        today: context.today,
        currency: context.currency,
        period: context.period,
        monthly: context.monthly.slice(-limits.monthly),
        recentMonthlyCategories,
        categoryChanges: context.categoryChanges
            ? trimCategoryChanges(context.categoryChanges, limits.categoryChanges)
            : null,
        summary: context.summary,
        expenseByCategory: take(context.expenseByCategory, limits.expenseCategories),
        incomeBySource: take(context.incomeBySource, limits.incomeSources),
        expenseByProject: take(context.expenseByProject, limits.projects),
        topMerchants: take(context.topMerchants, limits.merchants),
        accounts: {
            ...context.accounts,
            top: take(context.accounts.top, limits.accounts),
        },
        portfolio: {
            ...context.portfolio,
            holdings: take(context.portfolio.holdings, limits.holdings),
        },
        recurringCandidates: take(context.recurringCandidates, limits.recurring),
        budget: context.budget
            ? { ...context.budget, items: take(context.budget.items, limits.budgetItems) }
            : null,
        dataQuality: context.dataQuality,
        advances: context.advances,
        notes: context.notes,
    };
}

/** 給 LLM 的 JSON；預設用 compact JSON 省 token，debug 時可要求縮排。 */
export function serializeAssistantContext(
    context: AssistantContext,
    options: { profile?: AssistantContextProfile; pretty?: boolean } = {},
): string {
    const { profile = 'full', pretty = false } = options;
    return JSON.stringify(buildPromptContext(context, profile), null, pretty ? 1 : undefined);
}
/** 快速檢查：只有真的算得出數字才值得呼叫 API。 */
export function hasAssistantData(context: AssistantContext): boolean {
    return context.period.recordCount > 0;
}

/** 測試／除錯用：把 context 壓成一行摘要。 */
export function summarizeAssistantContext(context: AssistantContext): string {
    return [
        `區間 ${context.period.start ?? '—'} ~ ${context.period.end ?? '—'}`,
        `${context.summary.months} 個月`,
        `收入 $${context.summary.income}`,
        `支出 $${context.summary.expense}`,
    ].join(' / ');
}

