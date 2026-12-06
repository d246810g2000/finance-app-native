import React, { useCallback, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatMoney } from '../../../utils/format';
import type { HealthDashboard } from '../healthViewModel';
import { deltaLabel, pct } from './healthFormat';
import { GlanceTile } from './HealthMetricTiles';

type Props = {
    cashFlowSplit: HealthDashboard['cashFlowSplit'];
    savings: HealthDashboard['savings'];
    behavior: HealthDashboard['behavior'];
    structure: HealthDashboard['structure'];
    insightsCount: number;
    upcomingCount: number;
    reminderValue: string;
    reminderHint?: string;
    canOpenReminders: boolean;
    onSplitPress: (kind: 'livingIncome' | 'livingExpense' | 'investmentIncome' | 'investmentExpense') => void;
    onLivingNetPress?: () => void;
    onInvestmentNetPress?: () => void;
    onSavingsRatePress?: () => void;
    onAvgDailyPress?: () => void;
    onCategoryPress: (category: string) => void;
    onRemindersPress: () => void;
};

export default function HealthGlanceGrid({
    cashFlowSplit,
    savings,
    behavior,
    structure,
    insightsCount,
    upcomingCount,
    reminderValue,
    reminderHint,
    canOpenReminders,
    onSplitPress,
    onLivingNetPress,
    onInvestmentNetPress,
    onSavingsRatePress,
    onAvgDailyPress,
    onCategoryPress,
    onRemindersPress,
}: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(), []);

    const topCategory = structure[0];

    const onLiving = useCallback(
        () => (onLivingNetPress ? onLivingNetPress() : onSplitPress('livingExpense')),
        [onLivingNetPress, onSplitPress],
    );
    const onInvestment = useCallback(
        () => (onInvestmentNetPress ? onInvestmentNetPress() : onSplitPress('investmentExpense')),
        [onInvestmentNetPress, onSplitPress],
    );
    const onTopCategory = useCallback(
        () => {
            if (topCategory) onCategoryPress(topCategory.name);
        },
        [onCategoryPress, topCategory],
    );

    const livingNetColor = cashFlowSplit.livingNet >= 0 ? colors.green : colors.red;
    const investmentNetColor = cashFlowSplit.investmentNet >= 0 ? colors.green : colors.red;
    const categoryHint = topCategory?.deltaPct == null
        ? undefined
        : `${deltaLabel(topCategory.deltaPct)} 上月`;
    const reminderColor = insightsCount > 0
        ? colors.red
        : upcomingCount > 0
            ? colors.yellow
            : colors.textMuted;

    return (
        <View style={styles.glanceGrid}>
            <GlanceTile
                icon="home-outline"
                label="生活結餘"
                value={formatMoney(cashFlowSplit.livingNet)}
                valueColor={livingNetColor}
                onPress={onLiving}
                colors={colors}
            />
            <GlanceTile
                icon="trending-up-outline"
                label="投資結餘"
                value={formatMoney(cashFlowSplit.investmentNet)}
                valueColor={investmentNetColor}
                onPress={onInvestment}
                colors={colors}
            />
            <GlanceTile
                icon="pie-chart-outline"
                label="現金結餘率"
                value={pct(savings.averageRate, 0)}
                hint="近 12 個月合計"
                onPress={onSavingsRatePress}
                colors={colors}
            />
            <GlanceTile
                icon="calendar-outline"
                label="日均支出"
                value={formatMoney(behavior.avgDaily)}
                hint={`${behavior.txnCount} 筆`}
                onPress={onAvgDailyPress}
                colors={colors}
            />
            <GlanceTile
                icon="pricetag-outline"
                label={topCategory?.name ?? '主要支出'}
                value={topCategory ? `${Math.round(topCategory.pct)}%` : '—'}
                hint={categoryHint}
                onPress={topCategory ? onTopCategory : undefined}
                colors={colors}
            />
            <GlanceTile
                icon="notifications-outline"
                label="提醒"
                value={reminderValue}
                hint={reminderHint}
                valueColor={reminderColor}
                onPress={canOpenReminders ? onRemindersPress : undefined}
                colors={colors}
            />
        </View>
    );
}

const createStyles = () => StyleSheet.create({
    glanceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});