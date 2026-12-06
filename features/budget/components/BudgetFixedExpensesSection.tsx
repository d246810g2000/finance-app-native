import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, RADIUS, SHADOWS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatNumber } from '../../../utils/format';
import AppPressable from '../../../components/ui/AppPressable';
import { FixedProjectStatus } from '../../../types';

export interface BudgetFixedExpensesSectionProps {
    fixedProjectStatuses: FixedProjectStatus[];
    totalFixedSpent: number;
    fixedColor: string;
    onProjectPress: (projectName: string) => void;
}

function BudgetFixedExpensesSection({
    fixedProjectStatuses,
    totalFixedSpent,
    fixedColor,
    onProjectPress,
}: BudgetFixedExpensesSectionProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    if (fixedProjectStatuses.length === 0) {
        return null;
    }

    return (
        <View style={styles.groupSection}>
            <View style={[styles.groupHeader, { borderLeftColor: fixedColor }]}>
                <View style={styles.groupTitleRow}>
                    <Ionicons name="pin-outline" size={16} color={fixedColor} />
                    <Text style={styles.groupTitle}>固定支出</Text>
                </View>
                <Text style={styles.groupSubtitle}>
                    合計 <Text style={{ color: fixedColor, fontWeight: '800' }}>${formatNumber(totalFixedSpent)}</Text>
                </Text>
            </View>
            {fixedProjectStatuses.map(ps => (
                <AppPressable
                    key={ps.project}
                    onPress={() => onProjectPress(ps.project)}
                    style={styles.fixedProjectCard}
                    haptic="light"
                >
                    <View style={[styles.fixedProjectStrip, { backgroundColor: fixedColor }]} />
                    <View style={styles.fixedProjectContent}>
                        <Text style={styles.fixedProjectName}>{ps.project || '(無專案)'}</Text>
                        <Text style={[styles.fixedProjectAmount, { color: fixedColor }]}>
                            ${formatNumber(ps.spent)}
                        </Text>
                    </View>
                </AppPressable>
            ))}
        </View>
    );
}

export default memo(BudgetFixedExpensesSection);

const createStyles = (colors: AppColors) => StyleSheet.create({
    groupSection: { marginTop: 14 },
    groupHeader: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        borderLeftWidth: 3, paddingLeft: 10, marginBottom: 10,
    },
    groupTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, letterSpacing: -0.2 },
    groupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    groupSubtitle: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    fixedProjectCard: {
        flexDirection: 'row', ...withContinuousRadius(RADIUS.md), marginBottom: 8, borderWidth: 1,
        overflow: 'hidden', backgroundColor: colors.surfaceContainer,
        borderColor: colors.outlineVariant, ...SHADOWS.sm,
    },
    fixedProjectStrip: { width: 4 },
    fixedProjectContent: {
        flex: 1, paddingVertical: 14, paddingHorizontal: 14,
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    },
    fixedProjectName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, letterSpacing: -0.3 },
    fixedProjectAmount: { fontSize: 16, fontWeight: '800', letterSpacing: -0.3 },
});