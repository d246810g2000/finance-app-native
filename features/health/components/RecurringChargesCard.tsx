import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AppPressable from '../../../components/ui/AppPressable';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatMoney } from '../../../utils/format';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import type { RecurringCharge } from '../../../services/health/financialHealthService';
import { formatRecurringCadence } from '../../../services/health/recurringCharges';
import { RECURRING_PREVIEW, shortDate } from './healthFormat';

type Props = {
    recurring: RecurringCharge[];
    periodicCount: number;
    inferredCount: number;
    monthlyEstimate?: number;
    pendingCount?: number;
    onChargePress: (charge: RecurringCharge) => void;
    onExpandAll: () => void;
};

export default function RecurringChargesCard({
    recurring,
    periodicCount,
    inferredCount,
    monthlyEstimate,
    pendingCount = 0,
    onChargePress,
    onExpandAll,
}: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const preview = useMemo(
        () => recurring.slice(0, RECURRING_PREVIEW),
        [recurring],
    );

    if (recurring.length === 0 && !pendingCount) return null;
    if (recurring.length === 0) return null;

    return (
        <View style={styles.summaryCard}>
            <View style={styles.sparkHeader}>
                <Text style={styles.sparkTitle}>固定扣款</Text>
                <Text style={styles.sparkHint}>
                    {periodicCount} 筆週期
                    {inferredCount > 0 ? ` · ${inferredCount} 筆偵測` : ''}
                    {pendingCount > 0 ? ` · ${pendingCount} 待確認` : ''}
                </Text>
            </View>
            {monthlyEstimate != null && monthlyEstimate > 0 ? (
                <Text style={styles.estimateLine}>
                    已確認月估 {formatMoney(monthlyEstimate)}
                </Text>
            ) : null}
            {preview.map((charge, index) => (
                <RecurringRow
                    key={charge.id}
                    charge={charge}
                    showDivider={index > 0}
                    onPress={onChargePress}
                    styles={styles}
                />
            ))}
            {recurring.length > RECURRING_PREVIEW ? (
                <AppPressable
                    onPress={onExpandAll}
                    style={styles.listExpandButton}
                    pressedStyle={styles.pressed}
                    haptic="light"
                    accessibilityRole="button"
                    accessibilityLabel={`查看全部 ${recurring.length} 筆固定扣款`}
                >
                    <Text style={styles.expandButtonText}>
                        查看全部 {recurring.length} 筆
                    </Text>
                </AppPressable>
            ) : null}
        </View>
    );
}

function RecurringRow({
    charge,
    showDivider,
    onPress,
    styles,
}: {
    charge: RecurringCharge;
    showDivider: boolean;
    onPress: (charge: RecurringCharge) => void;
    styles: ReturnType<typeof createStyles>;
}) {
    const handlePress = useCallback(() => onPress(charge), [charge, onPress]);
    const rowStyle = showDivider ? [styles.recurringRow, styles.divider] : styles.recurringRow;

    return (
        <AppPressable
            onPress={handlePress}
            style={rowStyle}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${charge.merchant} ${formatMoney(charge.amount)}，查看歷次扣款`}
        >
            <View style={styles.recurringTop}>
                <Text style={styles.recurringName} numberOfLines={1}>{charge.merchant}</Text>
                <Text style={styles.recurringAmount}>{formatMoney(charge.amount)}</Text>
            </View>
            <Text style={styles.recurringMeta} numberOfLines={1}>
                {charge.source === 'periodic' ? '週期' : '偵測'}
                {' · '}
                {formatRecurringCadence(charge)}
                {' · '}
                {charge.occurrences} 次
                {' · 下次 '}
                {shortDate(charge.nextDate)}
            </Text>
        </AppPressable>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    pressed: { opacity: 0.55 },
    summaryCard: {
        backgroundColor: colors.surfaceContainer,
        ...withContinuousRadius(RADIUS.md),
        padding: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        overflow: 'hidden',
    },
    sparkHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 },
    sparkTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    sparkHint: { fontSize: 11, color: colors.textMuted },
    estimateLine: { fontSize: 12, color: colors.textMuted, marginBottom: 4 },
    recurringRow: { paddingVertical: 10 },
    recurringTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    recurringName: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '600', color: colors.textPrimary },
    recurringAmount: { fontSize: 14, fontWeight: '700', color: colors.red, fontVariant: ['tabular-nums'] },
    recurringMeta: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    listExpandButton: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    expandButtonText: { fontSize: 13, fontWeight: '600', color: colors.primary, marginRight: 2 },
});