/** buildAssistantContext 用的月統計／分類變化 helpers。 */
import { parseFormattedDate } from '../../utils/dateUtils';
import { buildMonthlyAggregateCache, toMonthKey } from '../health/financialHealthService';
import type { AssistantAmountItem, AssistantContext, AssistantMonthPoint } from './aiContextTypes';

export const round = (value: number): number => Math.round(value);
export const round1 = (value: number): number => Math.round(value * 10) / 10;

export function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1
        ? sorted[mid]
        : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function toAmountItems(
    totals: Record<string, number>,
    denominator: number,
    limit: number,
): AssistantAmountItem[] {
    return Object.entries(totals)
        .filter(([, amount]) => amount > 0)
        .sort(([, a], [, b]) => b - a)
        .slice(0, limit)
        .map(([name, amount]) => ({
            name,
            amount: round(amount),
            share: denominator > 0 ? round1((amount / denominator) * 100) : 0,
        }));
}

export function dateKeyInMonth(date: Date): string {
    return toMonthKey(date);
}

export function endOfToday(today: Date): number {
    return new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999).getTime();
}

export function rowDate(row: { '日期'?: string }): Date {
    return parseFormattedDate(String(row['日期'] ?? ''));
}

export function buildRecentMonthlyCategories(
    monthKeys: string[],
    cache: ReturnType<typeof buildMonthlyAggregateCache>,
    currentMonthKey: string,
): AssistantContext['recentMonthlyCategories'] {
    return monthKeys.slice(-3).map(month => {
        const aggregate = cache.get(month);
        const sorted = Object.entries(aggregate?.categoryTotals ?? {})
            .filter(([, amount]) => amount > 0)
            .sort(([, a], [, b]) => b - a);
        const top = sorted.slice(0, 8);
        const topSum = top.reduce((sum, [, amount]) => sum + amount, 0);
        const totalExpense = aggregate?.expense ?? 0;
        return {
            month,
            isPartial: month === currentMonthKey,
            totalExpense: round(totalExpense),
            categories: top.map(([name, amount]) => ({ name, amount: round(amount) })),
            otherAmount: round(Math.max(0, totalExpense - topSum)),
        };
    });
}

export function buildCategoryChanges(
    monthKeys: string[],
    cache: ReturnType<typeof buildMonthlyAggregateCache>,
    currentMonthKey: string,
): AssistantContext['categoryChanges'] {
    const months = monthKeys.filter(key => key <= currentMonthKey);
    if (months.length < 2) return null;

    const currentMonth = months[months.length - 1];
    const previousMonth = months[months.length - 2];
    const currentTotals = cache.get(currentMonth)?.categoryTotals ?? {};
    const previousTotals = cache.get(previousMonth)?.categoryTotals ?? {};
    const names = new Set([
        ...Object.keys(currentTotals),
        ...Object.keys(previousTotals),
    ]);

    const rows = Array.from(names).map(name => {
        const current = currentTotals[name] ?? 0;
        const previous = previousTotals[name] ?? 0;
        const delta = current - previous;
        return {
            name,
            current: round(current),
            previous: round(previous),
            delta: round(delta),
            direction: (delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat') as 'up' | 'down' | 'flat',
        };
    }).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    const top = rows.slice(0, 8);
    const shown = new Set(top.map(row => row.name));
    const rest = rows.filter(row => !shown.has(row.name));
    const otherCurrent = rest.reduce((sum, row) => sum + row.current, 0);
    const otherPrevious = rest.reduce((sum, row) => sum + row.previous, 0);
    const currentTotal = cache.get(currentMonth)?.expense ?? 0;
    const previousTotal = cache.get(previousMonth)?.expense ?? 0;

    return {
        currentMonth,
        previousMonth,
        currentIsPartial: currentMonth === currentMonthKey,
        totalDelta: round(currentTotal - previousTotal),
        changes: top,
        other: {
            current: round(otherCurrent),
            previous: round(otherPrevious),
            delta: round(otherCurrent - otherPrevious),
        },
    };
}

export function buildMonthlyPoints(
    monthKeys: string[],
    cache: ReturnType<typeof buildMonthlyAggregateCache>,
    currentMonthKey: string,
): AssistantMonthPoint[] {
    return monthKeys.slice(-13).map(month => {
        const aggregate = cache.get(month);
        const income = aggregate?.income ?? 0;
        const expense = aggregate?.expense ?? 0;
        const net = income - expense;
        return {
            month,
            income: round(income),
            expense: round(expense),
            net: round(net),
            savingsRate: income > 0 ? round1((net / income) * 100) : null,
            fixedExpense: round(aggregate?.fixedExpense ?? 0),
            variableExpense: round(aggregate?.variableExpense ?? 0),
            investmentExpense: round(aggregate?.cashFlowSplit.investmentExpense ?? 0),
            isPartial: month === currentMonthKey,
        };
    });
}

