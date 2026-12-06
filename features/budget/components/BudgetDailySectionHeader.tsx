import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatNumber } from '../../../utils/format';
import SortChips from '../../../components/ui/SortChips';
import { BUDGET_SORT_OPTIONS } from './budgetSort';

export interface BudgetDailySectionHeaderProps {
    dailyRemaining: number;
    activeKey: string;
    direction: 'asc' | 'desc';
    onSortChange: (key: string, direction: 'asc' | 'desc') => void;
}

function BudgetDailySectionHeader({
    dailyRemaining,
    activeKey,
    direction,
    onSortChange,
}: BudgetDailySectionHeaderProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.groupSection}>
            <View style={[styles.groupHeader, { borderLeftColor: colors.green }]}>
                <View style={styles.groupTitleRow}>
                    <Ionicons name="wallet-outline" size={16} color={colors.green} />
                    <Text style={styles.groupTitle}>日常預算</Text>
                </View>
                <Text style={styles.groupSubtitle}>
                    {dailyRemaining >= 0 ? '剩餘 ' : '超支 '}
                    <Text style={{ color: dailyRemaining >= 0 ? colors.green : colors.red, fontWeight: '800' }}>
                        ${formatNumber(Math.abs(dailyRemaining))}
                    </Text>
                </Text>
            </View>

            <View style={styles.sortContainer}>
                <SortChips
                    options={BUDGET_SORT_OPTIONS}
                    activeKey={activeKey}
                    direction={direction}
                    onChange={onSortChange}
                />
            </View>
        </View>
    );
}

export default memo(BudgetDailySectionHeader);

const createStyles = (colors: AppColors) => StyleSheet.create({
    groupSection: { marginTop: 14 },
    groupHeader: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        borderLeftWidth: 3, paddingLeft: 10, marginBottom: 10,
    },
    groupTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, letterSpacing: -0.2 },
    groupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    groupSubtitle: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    sortContainer: { marginHorizontal: -16, marginBottom: 8 },
});