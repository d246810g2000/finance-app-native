/** AI 助手聚合上下文的型別（不含建置邏輯）。 */
import type { RecordIndex } from '../core/recordIndex';
import type { BudgetGlobalConfig, BudgetRule, CustomAccountMappings } from '../../types';

export interface AssistantContextInput {
    index: RecordIndex;
    /** 資產頁隱藏的帳戶；收支與帳戶餘額都會排除。 */
    excludedAccounts?: string[];
    customMappings?: CustomAccountMappings;
    budgetConfig?: BudgetGlobalConfig;
    budgets?: BudgetRule[];
    today?: Date;
}

export interface AssistantMonthPoint {
    month: string;
    income: number;
    expense: number;
    net: number;
    savingsRate: number | null;
    fixedExpense: number;
    variableExpense: number;
    investmentExpense: number;
    /** 本月尚未結束，數字不能直接和完整月份比較。 */
    isPartial: boolean;
}

export interface AssistantAmountItem {
    name: string;
    amount: number;
    share: number;
}

export interface AssistantHoldingItem {
    name: string;
    symbol?: string;
    account: string;
    shares: number;
    cost: number;
    share: number;
}

export interface AssistantAccountItem {
    name: string;
    category: string;
    balance: number;
}

export interface AssistantContext {
    generatedAt: string;
    today: string;
    period: {
        start: string | null;
        end: string | null;
        monthsCovered: number;
        recordCount: number;
        /** 月統計涵蓋的月份，例如 2025-11 ~ 2026-10。 */
        window: string | null;
    };
    currency: 'TWD';
    /** 視窗內每月收支，最多 13 個月（含本月）。 */
    monthly: AssistantMonthPoint[];
    /**
     * 最近 3 個月的分類明細（每月前 8 大，其餘併入 otherAmount）。
     * 用來回答「這個月比上個月哪裡增加最多」。
     */
    recentMonthlyCategories: Array<{
        month: string;
        isPartial: boolean;
        totalExpense: number;
        categories: Array<{ name: string; amount: number }>;
        otherAmount: number;
    }>;
    /**
     * 最近兩個月的分類增減，delta 已由 App 算好。
     * LLM 應直接引用，不要再自行相減。
     */
    categoryChanges: {
        currentMonth: string;
        previousMonth: string;
        currentIsPartial: boolean;
        totalDelta: number;
        changes: Array<{
            name: string;
            current: number;
            previous: number;
            delta: number;
            direction: 'up' | 'down' | 'flat';
        }>;
        other: { current: number; previous: number; delta: number };
    } | null;
    summary: {
        months: number;
        income: number;
        expense: number;
        net: number;
        savingsRate: number | null;
        averageMonthlyIncome: number;
        averageMonthlyExpense: number;
        medianMonthlyExpense: number;
        fixedExpense: number;
        variableExpense: number;
        investmentExpense: number;
        /** 依分類排除理財投資，但仍可能含裝潢、婚禮等資本專案。 */
        livingExpense: number;
        /** 只含已標日常專案；排除資本／事件／旅遊與未標專案。 */
        dailyLivingExpense: number;
        /** 同期未標專案的支出，可能包含生活費或資本支出。 */
        untaggedExpense: number;
        averageMonthlyDailyLivingExpense: number;
        averageMonthlyUntaggedExpense: number;
    };
    expenseByCategory: AssistantAmountItem[];
    incomeBySource: AssistantAmountItem[];
    expenseByProject: AssistantAmountItem[];
    topMerchants: AssistantAmountItem[];
    accounts: {
        assets: number;
        liabilities: number;
        netWorth: number;
        byCategory: AssistantAmountItem[];
        top: AssistantAccountItem[];
        uncategorizedAccounts: string[];
    };
    portfolio: {
        holdingCount: number;
        totalCost: number;
        top1Share: number;
        top3Share: number;
        holdings: AssistantHoldingItem[];
        dividendsTotal: number;
        /** 沒有即時報價，因此未實現損益不可推論。 */
        hasMarketQuotes: false;
    };
    /**
     * 規則偵測出的固定扣款「候選」。可能是訂閱，也可能是分期或常去店家，
     * 不能當成確認的訂閱清單。
     */
    recurringCandidates: Array<{
        merchant: string;
        amount: number;
        intervalDays: number;
        occurrences: number;
        lastDate: string;
        nextDate: string;
        source: 'periodic' | 'inferred';
    }>;
    budget: {
        month: string;
        totalDailyBudget: number;
        totalDailySpent: number;
        unbudgetedDailySpent: number;
        totalFixedSpent: number;
        totalDailyRemaining: number;
        items: Array<{
            category: string;
            limit: number;
            spent: number;
            remaining: number;
            percentage: number;
            status: string;
        }>;
    } | null;
    dataQuality: {
        untaggedExpenseCount: number;
        untaggedExpenseAmount: number;
        missingTimeCount: number;
        missingTimeRate: number;
        futureDatedCount: number;
        foreignCurrencyCount: number;
        emptyMerchantFieldCount: number;
        duplicateCandidateGroups: number;
    };
    /** 代墊：兩側都不在 income／expense，但未收回仍是應收款。 */
    advances: {
        paidTotal: number;
        recoveredTotal: number;
        outstanding: number;
        paidCount: number;
        recoveredCount: number;
        lastDate: string | null;
    };
    /** 給模型看的口徑提醒；不是使用者資料。 */
    notes: string[];
}

