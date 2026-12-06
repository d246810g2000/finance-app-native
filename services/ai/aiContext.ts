/**
 * AI 助手用的「聚合上下文」。
 *
 * 原則：
 * - 只送統計值，不送逐筆交易、備註或發票內容。
 * - 所有數字都由既有 service／純函式算出，LLM 只負責解讀。
 * - 口徑盡量跟健檢頁一致：轉帳、代付、SYSTEM 不列入收支。
 */
import type { BudgetGlobalConfig } from '../../types';
import { parseFormattedDate } from '../../utils/dateUtils';
import { initializeAccountData, updateAccountBalancesAndSnapshots } from '../ledger/aggregationService';
import { calculateBudgetStatus } from '../budget/budgetService';
import {
    buildMonthlyAggregateCache,
    detectRecurringCharges,
    getIncomeExpenseRows,
    toMonthKey,
    type HealthScopeOptions,
} from '../health/financialHealthService';
import { buildCurrentHoldings, buildPortfolio } from '../investment/portfolioService';
import { deriveStockData } from '../investment/stockTradeService';
import { buildAdvanceSummary } from '../health/advanceService';
import { buildDataQualityReport } from '../health/dataQualityService';
import { PROJECT_DEFINITIONS } from '../project/projectDefinitions';
import { classifyCashFlowBucket } from '../health/cashFlowClassification';
import type {
    AssistantAccountItem,
    AssistantContext,
    AssistantContextInput,
} from './aiContextTypes';
import {
    buildCategoryChanges,
    buildMonthlyPoints,
    buildRecentMonthlyCategories,
    dateKeyInMonth,
    endOfToday,
    median,
    round,
    round1,
    rowDate,
    toAmountItems,
} from './aiContextBuilders';

export type {
    AssistantAccountItem,
    AssistantAmountItem,
    AssistantContext,
    AssistantContextInput,
    AssistantHoldingItem,
    AssistantMonthPoint,
} from './aiContextTypes';
export type { AssistantContextProfile } from './aiContextPrompt';
export {
    buildPromptContext,
    hasAssistantData,
    serializeAssistantContext,
    summarizeAssistantContext,
} from './aiContextPrompt';

/** 資本／事件專案不列入日常現金流；旅遊專案用 YYMMDD- 前綴。 */
const CAPITAL_OR_EVENT_PROJECTS = new Set(
    PROJECT_DEFINITIONS
        .filter(definition => definition.owner === 'capital' || definition.owner === 'event')
        .map(definition => definition.name),
);

function isDailyLivingProject(project: string): boolean {
    const name = project.trim();
    if (/^\d{6}-/.test(name)) return false;
    return !CAPITAL_OR_EVENT_PROJECTS.has(name);
}

export function buildAssistantContext(input: AssistantContextInput): AssistantContext {
    const today = input.today ?? new Date();
    const todayKey = dateKeyInMonth(today);
    const todayEnd = endOfToday(today);
    const budgetConfig: BudgetGlobalConfig = input.budgetConfig ?? {
        includedProjects: [],
        splitProjects: [],
        projectGroups: {},
    };

    const scope: HealthScopeOptions = {
        ownership: 'all',
        excludedAccounts: input.excludedAccounts ?? [],
        splitProjects: budgetConfig.splitProjects,
        projectLens: 'all',
    };

    // 帳戶餘額、持股與固定扣款都以「今天」為截止，避免未來預排交易扭曲現況。
    const recordsUpToToday = input.index.records.filter(record => {
        const date = parseFormattedDate(String(record['日期'] ?? ''));
        return !Number.isNaN(date.getTime()) && date.getTime() <= todayEnd;
    });

    // 與健檢頁相同的收支口徑：轉帳／代付／SYSTEM 已排除，分帳專案已折半。
    const rows = getIncomeExpenseRows(input.index.records, scope);
    const advances = buildAdvanceSummary(input.index.records, {
        through: today,
        excludedAccounts: input.excludedAccounts,
    });
    const monthlyCache = buildMonthlyAggregateCache(rows, budgetConfig);
    const allMonthKeys = Array.from(monthlyCache.keys()).sort();
    // 未來月份的資料另外用 dataQuality 提示，不混進趨勢圖。
    const trendMonthKeys = allMonthKeys.filter(key => key <= todayKey);
    const completedMonthKeys = allMonthKeys.filter(key => key < todayKey);
    const summaryMonthKeys = (completedMonthKeys.length > 0 ? completedMonthKeys : trendMonthKeys).slice(-12);
    const summaryMonthSet = new Set(summaryMonthKeys);
    const currentMonthKey = todayKey;

    let income = 0;
    let expense = 0;
    let fixedExpense = 0;
    let variableExpense = 0;
    let investmentExpense = 0;
    let livingExpense = 0;
    let dailyLivingExpense = 0;
    let untaggedExpense = 0;
    const categoryTotals: Record<string, number> = {};
    const incomeSourceTotals: Record<string, number> = {};
    const projectTotals: Record<string, number> = {};
    const merchantTotals: Record<string, number> = {};

    for (const monthKey of summaryMonthKeys) {
        const aggregate = monthlyCache.get(monthKey);
        if (!aggregate) continue;
        income += aggregate.income;
        expense += aggregate.expense;
        fixedExpense += aggregate.fixedExpense;
        variableExpense += aggregate.variableExpense;
        investmentExpense += aggregate.cashFlowSplit.investmentExpense;
        livingExpense += aggregate.cashFlowSplit.livingExpense;
        for (const [name, amount] of Object.entries(aggregate.categoryTotals)) {
            categoryTotals[name] = (categoryTotals[name] ?? 0) + amount;
        }
        for (const [name, amount] of Object.entries(aggregate.incomeCategoryTotals)) {
            incomeSourceTotals[name] = (incomeSourceTotals[name] ?? 0) + amount;
        }
    }

    for (const row of rows) {
        if (row['記錄類型'] !== '支出') continue;
        const date = rowDate(row);
        if (Number.isNaN(date.getTime())) continue;
        if (!summaryMonthSet.has(dateKeyInMonth(date))) continue;
        const amount = Math.abs(Number(row['金額']) || 0);
        const rawProject = (row['專案'] || '').trim();
        const project = rawProject || '未標專案';
        projectTotals[project] = (projectTotals[project] ?? 0) + amount;
        const merchant = (row['商家'] || '').trim() || '未分類';
        merchantTotals[merchant] = (merchantTotals[merchant] ?? 0) + amount;

        if (!rawProject) untaggedExpense += amount;

        const bucket = classifyCashFlowBucket(
            '支出',
            row['主類別'] || '',
            row['子類別'] || '',
        );
        if (
            bucket !== 'investment'
            && rawProject !== ''
            && isDailyLivingProject(rawProject)
        ) {
            dailyLivingExpense += amount;
        }
    }

    const monthlyExpenses = summaryMonthKeys
        .map(key => monthlyCache.get(key)?.expense ?? 0)
        .filter(value => value > 0);
    const net = income - expense;

    // ── 帳戶餘額（含未分類帳戶；排除設定中隱藏的帳戶） ──
    const { accountRunningBalances, finalAccountsSummary } = initializeAccountData(
        recordsUpToToday,
        null,
        input.excludedAccounts ?? [],
        input.customMappings ?? {},
    );
    // initializeAccountData 只建立帳戶；實際餘額要再套用交易。
    updateAccountBalancesAndSnapshots(
        recordsUpToToday.filter(record => (
            String(record['分類'] ?? '') !== 'SYSTEM'
            && String(record['主類別'] ?? '') !== 'SYSTEM'
        )),
        accountRunningBalances,
    );
    const categoryBalances: Record<string, number> = {};
    const accountItems: AssistantAccountItem[] = [];
    let assets = 0;
    let liabilities = 0;
    const uncategorizedAccounts: string[] = [];

    for (const [name, runningBalance] of Object.entries(accountRunningBalances)) {
        const balance = round(runningBalance);
        if (balance === 0) continue;
        const category = finalAccountsSummary[name]?.category || '未分類';
        categoryBalances[category] = (categoryBalances[category] ?? 0) + balance;
        if (balance > 0) assets += balance;
        else liabilities += -balance;
        if (category === '未分類') uncategorizedAccounts.push(name);
        accountItems.push({ name, category, balance });
    }
    accountItems.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));

    // ── 投資組合（只算成本；沒有報價就不推論市值） ──
    let portfolio: AssistantContext['portfolio'] = {
        holdingCount: 0,
        totalCost: 0,
        top1Share: 0,
        top3Share: 0,
        holdings: [],
        dividendsTotal: 0,
        hasMarketQuotes: false,
    };
    try {
        const parsed = deriveStockData(recordsUpToToday);
        const result = buildPortfolio(parsed.trades);
        // 同一檔股票可能分散在多個帳戶；集中度要用合併後的口徑。
        const accountByHolding = new Map<string, Set<string>>();
        for (const position of result.positions) {
            const key = position.symbol || `name:${position.name}`;
            const accounts = accountByHolding.get(key) ?? new Set<string>();
            accounts.add(position.account);
            accountByHolding.set(key, accounts);
        }
        const holdings = buildCurrentHoldings(result.positions)
            .filter(position => position.shares > 0 && position.totalCost > 0)
            .sort((a, b) => b.totalCost - a.totalCost);
        const totalCost = holdings.reduce((sum, position) => sum + position.totalCost, 0);
        const share = (value: number) => totalCost > 0 ? round1((value / totalCost) * 100) : 0;
        portfolio = {
            holdingCount: holdings.length,
            totalCost: round(totalCost),
            top1Share: holdings[0] ? share(holdings[0].totalCost) : 0,
            top3Share: share(holdings.slice(0, 3).reduce((sum, position) => sum + position.totalCost, 0)),
            holdings: holdings.slice(0, 8).map(position => {
                const accounts = Array.from(accountByHolding.get(position.id) ?? []);
                return {
                    name: position.name,
                    symbol: position.symbol,
                    account: accounts.length === 1 ? accounts[0] : '多個帳戶',
                    shares: position.shares,
                    cost: round(position.totalCost),
                    share: share(position.totalCost),
                };
            }),
            dividendsTotal: round(parsed.dividends.reduce((sum, dividend) => sum + dividend.amount, 0)),
            hasMarketQuotes: false,
        };
    } catch {
        // 股票備註格式壞掉時，不讓整個助手失效。
    }

    // ── 固定扣款（heuristic，仍是既有規則的輸出） ──
    let recurringCandidates: AssistantContext['recurringCandidates'] = [];
    try {
        const recurringRows = rows.filter(row => {
            const date = rowDate(row);
            return !Number.isNaN(date.getTime()) && date.getTime() <= todayEnd;
        });
        recurringCandidates = detectRecurringCharges(input.index.records, {
            ...scope,
            preparedRows: recurringRows,
            scopeApplied: true,
        })
            .slice(0, 8)
            .map(charge => ({
                merchant: charge.merchant,
                amount: round(charge.amount),
                intervalDays: charge.intervalDays,
                occurrences: charge.occurrences,
                lastDate: charge.lastDate,
                nextDate: charge.nextDate,
                source: charge.source,
            }));
    } catch {
        recurringCandidates = [];
    }

    // ── 預算（只有使用者設過預算才送） ──
    let budget: AssistantContext['budget'] = null;
    if ((input.budgets?.length ?? 0) > 0) {
        try {
            const status = calculateBudgetStatus(
                input.index.records,
                input.budgets ?? [],
                today,
                budgetConfig,
                input.index,
            );
            budget = {
                month: currentMonthKey,
                totalDailyBudget: round(status.totalDailyBudget),
                totalDailySpent: round(status.totalDailySpent),
                totalDailyRemaining: round(status.totalDailyBudget - status.totalDailySpent),
                unbudgetedDailySpent: round(status.dailyUnbudgetedSpent),
                totalFixedSpent: round(status.totalFixedSpent),
                items: [...status.dailyStatuses]
                    .sort((a, b) => b.percentage - a.percentage)
                    .slice(0, 6)
                    .map(item => ({
                        category: item.rule.category,
                        limit: round(item.originalLimit ?? item.rule.monthlyLimit),
                        spent: round(item.spent),
                        remaining: round((item.originalLimit ?? item.rule.monthlyLimit) - item.spent),
                        percentage: round1(item.percentage),
                        status: item.status,
                    })),
            };
        } catch {
            budget = null;
        }
    }

    // ── 資料品質（與健檢頁共用 services/health/dataQualityService） ──
    const dataQuality = buildDataQualityReport(input.index.records, {
        excludedAccounts: input.excludedAccounts,
        today,
    });
    const untaggedExpenseCount = dataQuality.untagged.count;
    const untaggedExpenseAmount = dataQuality.untagged.amountTwd;
    const missingTimeCount = dataQuality.missingTimeCount;
    const datedCount = dataQuality.datedCount;
    const futureDatedCount = dataQuality.futureDatedCount;
    const foreignCurrencyCount = dataQuality.foreignCurrencyCount;
    const emptyMerchantFieldCount = dataQuality.emptyMerchantFieldCount;
    const duplicateCandidateGroups = dataQuality.duplicateGroups.length;

    const plausibleRecords = input.index.sorted.filter(record => (
        record.date !== null && record.date.getFullYear() >= 1900
    ));
    const start = plausibleRecords[0]?.dateKey ?? null;
    const end = plausibleRecords[plausibleRecords.length - 1]?.dateKey ?? null;
    const window = summaryMonthKeys.length > 0
        ? `${summaryMonthKeys[0]} ~ ${summaryMonthKeys[summaryMonthKeys.length - 1]}`
        : null;

    const notes: string[] = [
        '金額單位都是新台幣（TWD），已四捨五入到整數；比例為百分比。',
        'income／expense 已排除轉帳、代付、期初餘額與 SYSTEM；分帳專案已折半，投資股票只有進共享帳戶才折半。',
        'income 只含所得分類；股票價差、理賠、獎金等一次性收入仍計入 income，但不可當成經常性收入。判斷儲蓄率前先看 incomeBySource。',
        'accounts 是實際帳戶餘額與淨資產，沒有折半；不要用 income／expense 的個人份額去推算帳戶餘額。',
        'expense 包含裝潢、婚禮等資本／事件專案；livingExpense 只排除理財投資，dailyLivingExpense 再排除資本／事件／旅遊與未標專案。回答「生活費」時用 dailyLivingExpense；要每月平均時直接用 averageMonthlyDailyLivingExpense，不要自己除。',
        'summary.untaggedExpense 是同期未標專案支出；平均看 averageMonthlyUntaggedExpense。',
        'topMerchants 可能包含以「分類-子分類」代替的商家名稱（商家欄位空白時）。',
        'recentMonthlyCategories 只列每月前 8 大分類，其餘併入 otherAmount。',
        'categoryChanges 的 delta 已由 App 算好（current - previous）；回答增減時直接引用，不要再相減。',
        'duplicateCandidateGroups 只計同日、同額、同分類、同子分類、同帳戶、同專案的支出；不同專案的相似紀錄是刻意分開記的，不要建議合併。',
        'budget.items 的 remaining 與 totalDailyRemaining 也已算好，直接引用。',
        'fixedExpense＋variableExpense＝expense；investmentExpense 是「理財投資」分類的子集，可能與 variableExpense 重疊。',
        'portfolio 只有持股成本，沒有即時報價，因此不能推論市值或未實現損益。',
        'recurringCandidates 裡 source=periodic 是 AndroMoney 週期欄位，比節奏偵測可靠；source=inferred 只是候選，可能是訂閱、分期或常去店家。',
        'recurringCandidates.nextDate 是由最近一次扣款加間隔推算，不是保證日期。',
        '目前月份（isPartial=true）尚未結束，不能直接和完整月份比較。',
    ];
    if (futureDatedCount > 0) {
        notes.push(`有 ${futureDatedCount} 筆未來日期的交易，解讀趨勢時要避開。`);
    }
    if (untaggedExpenseCount > 0) {
        notes.push(`有 ${untaggedExpenseCount} 筆未標專案的支出（約 $${round(untaggedExpenseAmount)}），分類結論可能不完整。`);
    }
    if (advances.paidCount > 0 && round(advances.outstanding) !== 0) {
        notes.push(
            `代墊未收回 $${round(advances.outstanding)}（累計墊付 $${round(advances.paidTotal)}、收回 $${round(advances.recoveredTotal)}）；這筆不計入 income／expense，但屬於應收款。`,
        );
    }
    if (round(fixedExpense) === 0) {
        notes.push('fixedExpense 為 0 可能只是尚未在預算設定中把專案標成固定支出，不代表沒有固定支出；請改看 recurringCandidates。');
    }
    if (currentMonthKey !== (trendMonthKeys[trendMonthKeys.length - 1] ?? currentMonthKey)) {
        notes.push(`monthly 的最後一個月是 ${trendMonthKeys[trendMonthKeys.length - 1]}，不是今天所屬的 ${currentMonthKey}；本月可能還沒有資料。`);
    }
    if (input.index.records.length === 0) {
        notes.push('目前沒有任何交易資料。');
    }

    return {
        generatedAt: today.toISOString(),
        today: todayKey,
        period: {
            start,
            end,
            monthsCovered: allMonthKeys.length,
            recordCount: datedCount,
            window,
        },
        currency: 'TWD',
        monthly: buildMonthlyPoints(trendMonthKeys, monthlyCache, currentMonthKey),
        recentMonthlyCategories: buildRecentMonthlyCategories(
            trendMonthKeys,
            monthlyCache,
            currentMonthKey,
        ),
        categoryChanges: buildCategoryChanges(
            trendMonthKeys,
            monthlyCache,
            currentMonthKey,
        ),
        summary: {
            months: summaryMonthKeys.length,
            income: round(income),
            expense: round(expense),
            net: round(net),
            savingsRate: income > 0 ? round1((net / income) * 100) : null,
            averageMonthlyIncome: summaryMonthKeys.length > 0 ? round(income / summaryMonthKeys.length) : 0,
            averageMonthlyExpense: summaryMonthKeys.length > 0 ? round(expense / summaryMonthKeys.length) : 0,
            medianMonthlyExpense: round(median(monthlyExpenses)),
            fixedExpense: round(fixedExpense),
            variableExpense: round(variableExpense),
            investmentExpense: round(investmentExpense),
            livingExpense: round(livingExpense),
            dailyLivingExpense: round(dailyLivingExpense),
            untaggedExpense: round(untaggedExpense),
            averageMonthlyDailyLivingExpense: summaryMonthKeys.length > 0
                ? round(dailyLivingExpense / summaryMonthKeys.length)
                : 0,
            averageMonthlyUntaggedExpense: summaryMonthKeys.length > 0
                ? round(untaggedExpense / summaryMonthKeys.length)
                : 0,
        },
        expenseByCategory: toAmountItems(categoryTotals, expense, 10),
        incomeBySource: toAmountItems(incomeSourceTotals, income, 6),
        expenseByProject: toAmountItems(projectTotals, expense, 10),
        topMerchants: toAmountItems(merchantTotals, expense, 8),
        accounts: {
            assets: round(assets),
            liabilities: round(liabilities),
            netWorth: round(assets - liabilities),
            byCategory: Object.entries(categoryBalances)
                .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
                .map(([name, balance]) => ({
                    name,
                    amount: round(balance),
                    share: assets + liabilities > 0
                        ? round1((Math.abs(balance) / (assets + liabilities)) * 100)
                        : 0,
                })),
            top: accountItems.slice(0, 8),
            uncategorizedAccounts,
        },
        portfolio,
        recurringCandidates,
        budget,
        dataQuality: {
            untaggedExpenseCount,
            untaggedExpenseAmount: round(untaggedExpenseAmount),
            missingTimeCount,
            missingTimeRate: datedCount > 0 ? round1((missingTimeCount / datedCount) * 100) : 0,
            futureDatedCount,
            foreignCurrencyCount,
            emptyMerchantFieldCount,
            duplicateCandidateGroups,
        },
        advances: {
            paidTotal: round(advances.paidTotal),
            recoveredTotal: round(advances.recoveredTotal),
            outstanding: round(advances.outstanding),
            paidCount: advances.paidCount,
            recoveredCount: advances.recoveredCount,
            lastDate: advances.lastDate,
        },
        notes,
    };
}

