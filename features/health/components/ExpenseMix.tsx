import React, { memo, useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AppPressable from '../../../components/ui/AppPressable';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import type { HealthDashboard } from '../healthViewModel';

type Props = {
    items: HealthDashboard['structure'];
    onOpenCategory: (category: string) => void;
};

const ExpenseMix = memo(function ExpenseMix({ items, onOpenCategory }: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const top = items.slice(0, 3);
    const total = items.reduce((sum, item) => sum + item.amount, 0);
    const shown = top.reduce((sum, item) => sum + item.amount, 0);
    const rest = Math.max(0, total - shown);
    const segments = useMemo(() => [
        ...top.map((item, index) => ({
            key: item.name,
            name: item.name,
            amount: item.amount,
            color: [colors.primary, colors.green, colors.yellow][index] ?? colors.primary,
            pressable: true,
        })),
        ...(rest > 0 ? [{ key: '其他', name: '其他', amount: rest, color: colors.outlineVariant, pressable: false }] : []),
    ], [colors.green, colors.outlineVariant, colors.primary, colors.yellow, rest, top]);

    if (total <= 0) return null;

    return (
        <View style={styles.summaryCard}>
            <Text style={styles.sparkTitle}>支出占比</Text>
            <View style={styles.mixTrack}>
                {segments.map((segment) => (
                    <MixSegment key={segment.key} segment={segment} styles={styles} />
                ))}
            </View>
            <View style={styles.mixLegend}>
                {segments.map((segment) => (
                    <MixLegendItem
                        key={segment.key}
                        segment={segment}
                        total={total}
                        onOpenCategory={onOpenCategory}
                        styles={styles}
                    />
                ))}
            </View>
        </View>
    );
});

export default ExpenseMix;

function MixSegment({
    segment,
    styles,
}: {
    segment: { key: string; amount: number; color: string };
    styles: ReturnType<typeof createStyles>;
}) {
    const segmentStyle = useMemo(
        () => [styles.mixSegment, { flex: segment.amount, backgroundColor: segment.color }],
        [segment.amount, segment.color, styles.mixSegment],
    );
    return <View style={segmentStyle} />;
}

function MixLegendItem({
    segment,
    total,
    onOpenCategory,
    styles,
}: {
    segment: { key: string; name: string; amount: number; pressable: boolean };
    total: number;
    onOpenCategory: (category: string) => void;
    styles: ReturnType<typeof createStyles>;
}) {
    const label = `${segment.name} ${Math.round((segment.amount / total) * 100)}%`;
    const onPress = useCallback(() => onOpenCategory(segment.name), [onOpenCategory, segment.name]);

    if (!segment.pressable) {
        return <Text style={styles.mixLegendText}>{label}</Text>;
    }
    return (
        <AppPressable
            onPress={onPress}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`查看${segment.name}支出明細`}
        >
            <Text style={styles.mixLegendText}>{label}</Text>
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
    sparkTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    mixTrack: {
        flexDirection: 'row',
        height: 10,
        borderRadius: 5,
        overflow: 'hidden',
        backgroundColor: colors.divider,
        marginTop: 10,
        marginBottom: 8,
    },
    mixSegment: { height: '100%' },
    mixLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    mixLegendText: { fontSize: 12, color: colors.textSecondary },
});