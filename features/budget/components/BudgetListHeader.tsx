import React, { memo } from 'react';
import { View } from 'react-native';
import { FixedProjectStatus } from '../../../types';
import BudgetSummaryCard from './BudgetSummaryCard';
import BudgetFixedExpensesSection from './BudgetFixedExpensesSection';
import BudgetDailySectionHeader from './BudgetDailySectionHeader';

export interface BudgetListHeaderProps {
    totalBudget: number;
    totalFixedSpent: number;
    totalDailySpent: number;
    disposableDailyBudget: number;
    dailyRemaining: number;
    fixedColor: string;
    dailyColor: string;
    fixedProjectStatuses: FixedProjectStatus[];
    onFixedProjectPress: (projectName: string) => void;
    activeKey: string;
    sortDirection: 'asc' | 'desc';
    onSortChange: (key: string, direction: 'asc' | 'desc') => void;
}

function BudgetListHeader({
    totalBudget,
    totalFixedSpent,
    totalDailySpent,
    disposableDailyBudget,
    dailyRemaining,
    fixedColor,
    dailyColor,
    fixedProjectStatuses,
    onFixedProjectPress,
    activeKey,
    sortDirection,
    onSortChange,
}: BudgetListHeaderProps) {
    return (
        <View>
            <BudgetSummaryCard
                totalBudget={totalBudget}
                totalFixedSpent={totalFixedSpent}
                totalDailySpent={totalDailySpent}
                disposableDailyBudget={disposableDailyBudget}
                dailyRemaining={dailyRemaining}
                fixedColor={fixedColor}
                dailyColor={dailyColor}
            />
            <BudgetFixedExpensesSection
                fixedProjectStatuses={fixedProjectStatuses}
                totalFixedSpent={totalFixedSpent}
                fixedColor={fixedColor}
                onProjectPress={onFixedProjectPress}
            />
            <BudgetDailySectionHeader
                dailyRemaining={dailyRemaining}
                activeKey={activeKey}
                direction={sortDirection}
                onSortChange={onSortChange}
            />
        </View>
    );
}

export default memo(BudgetListHeader);