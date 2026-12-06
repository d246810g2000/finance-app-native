import React, { useCallback, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import AppPressable from '../../../components/ui/AppPressable';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatMoney } from '../../../utils/format';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import type { HealthDashboard } from '../healthViewModel';
import { SCORE_PARTS } from './healthFormat';
import { KpiMetric } from './HealthMetricTiles';

type ScoreKey = keyof HealthDashboard['health']['breakdown'];

type Props = {
    health: HealthDashboard['health'];
    scoreColor: (score: number | null) => string;
    onKpiPress: (kind: 'income' | 'expense' | 'net') => void;
    onScorePress: (scoreKey: ScoreKey) => void;
    onScoreTotalPress?: () => void;
};

export default function HealthKpiCard({
    health,
    scoreColor,
    onKpiPress,
    onScorePress,
    onScoreTotalPress,
}: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const onIncome = useCallback(() => onKpiPress('income'), [onKpiPress]);
    const onExpense = useCallback(() => onKpiPress('expense'), [onKpiPress]);
    const onNet = useCallback(() => onKpiPress('net'), [onKpiPress]);

    const netValueColor = health.kpi.net >= 0 ? colors.green : colors.red;
    const scoreValue = health.score === null ? '—' : String(health.score);
    const scoreValueColor = scoreColor(health.score);

    return (
        <View style={styles.kpiCard}>
            <View style={styles.kpiRow}>
                <KpiMetric
                    label="收入"
                    value={formatMoney(health.kpi.income)}
                    valueColor={colors.green}
                    onPress={onIncome}
                    colors={colors}
                />
                <View style={styles.kpiDivider} />
                <KpiMetric
                    label="支出"
                    value={formatMoney(health.kpi.expense)}
                    valueColor={colors.red}
                    onPress={onExpense}
                    colors={colors}
                />
                <View style={styles.kpiDivider} />
                <KpiMetric
                    label="結餘"
                    value={formatMoney(health.kpi.net)}
                    valueColor={netValueColor}
                    onPress={onNet}
                    colors={colors}
                />
                <View style={styles.kpiDivider} />
                <KpiMetric
                    label="分數"
                    value={scoreValue}
                    valueColor={scoreValueColor}
                    onPress={onScoreTotalPress}
                    colors={colors}
                />
            </View>
            <View style={styles.scoreStrip}>
                {SCORE_PARTS.map(([label, key, max], index) => {
                    const value = health.breakdown[key];
                    const ratio = max > 0 ? value / max : 0;
                    const tone = scoreColor(ratio * 100);
                    return (
                        <React.Fragment key={key}>
                            {index > 0 ? <View style={styles.scoreDivider} /> : null}
                            <ScoreCell
                                label={label}
                                value={value}
                                max={max}
                                ratio={ratio}
                                tone={tone}
                                onPress={() => onScorePress(key)}
                                styles={styles}
                            />
                        </React.Fragment>
                    );
                })}
            </View>
        </View>
    );
}

function ScoreCell({
    label,
    value,
    max,
    ratio,
    tone,
    onPress,
    styles,
}: {
    label: string;
    value: number;
    max: number;
    ratio: number;
    tone: string;
    onPress: () => void;
    styles: ReturnType<typeof createStyles>;
}) {
    const fillStyle = useMemo(
        () => ({
            width: `${Math.min(100, ratio * 100)}%` as const,
            backgroundColor: tone,
        }),
        [ratio, tone],
    );

    return (
        <AppPressable
            onPress={onPress}
            style={styles.scoreCell}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${label} ${value} 分，滿分 ${max}`}
        >
            <Text style={styles.scoreCellLabel} numberOfLines={1}>{label}</Text>
            <Text style={[styles.scoreCellValue, { color: tone }]}>{value}</Text>
            <View style={styles.scoreCellTrack}>
                <View style={[styles.scoreCellFill, fillStyle]} />
            </View>
        </AppPressable>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    pressed: { opacity: 0.55 },
    kpiCard: {
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingTop: 10,
        paddingBottom: 8,
        paddingHorizontal: 6,
    },
    kpiRow: { flexDirection: 'row', alignItems: 'center' },
    kpiDivider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: colors.outlineVariant },
    scoreStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.divider,
    },
    scoreCell: { flex: 1, alignItems: 'center', gap: 3, minWidth: 0, paddingHorizontal: 2 },
    scoreCellLabel: { fontSize: 10, fontWeight: '600', color: colors.textMuted },
    scoreCellValue: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
    scoreCellTrack: {
        width: '72%',
        height: 3,
        borderRadius: 2,
        overflow: 'hidden',
        backgroundColor: colors.divider,
    },
    scoreCellFill: { height: '100%', borderRadius: 2 },
    scoreDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.outlineVariant },
});