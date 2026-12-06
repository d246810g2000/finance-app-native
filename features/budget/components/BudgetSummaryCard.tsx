import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatNumber } from '../../../utils/format';

export interface BudgetSummaryCardProps {
    totalBudget: number;
    totalFixedSpent: number;
    totalDailySpent: number;
    disposableDailyBudget: number;
    dailyRemaining: number;
    fixedColor: string;
    dailyColor: string;
}

function BudgetSummaryCard({
    totalBudget,
    totalFixedSpent,
    totalDailySpent,
    disposableDailyBudget,
    dailyRemaining,
    fixedColor,
    dailyColor,
}: BudgetSummaryCardProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.summaryCard}>
            <LinearGradient
                colors={colors.accentGradientShape as [string, string]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.summaryCardAccent}
            />
            <View style={styles.segBarContainer}>
                <View style={styles.segBarTrack}>
                    {totalBudget > 0 && (
                        <>
                            <View style={[styles.segBarFill, {
                                width: `${Math.min((totalFixedSpent / totalBudget) * 100, 100)}%`,
                                backgroundColor: fixedColor,
                                borderTopLeftRadius: 4, borderBottomLeftRadius: 4,
                            }]} />
                            <View style={[styles.segBarFill, {
                                width: `${Math.min((totalDailySpent / totalBudget) * 100, Math.max(0, 100 - (totalFixedSpent / totalBudget) * 100))}%`,
                                backgroundColor: dailyColor,
                            }]} />
                        </>
                    )}
                </View>
                <View style={styles.segLegendRow}>
                    <View style={styles.segLegendItem}>
                        <View style={[styles.segLegendDot, { backgroundColor: fixedColor }]} />
                        <Text style={styles.segLegendText}>固定</Text>
                    </View>
                    <View style={styles.segLegendItem}>
                        <View style={[styles.segLegendDot, { backgroundColor: dailyColor }]} />
                        <Text style={styles.segLegendText}>日常</Text>
                    </View>
                    <View style={styles.segLegendItem}>
                        <View style={[styles.segLegendDot, { backgroundColor: colors.divider }]} />
                        <Text style={styles.segLegendText}>剩餘</Text>
                    </View>
                </View>
            </View>

            <View style={styles.metricsGrid}>
                <View style={styles.metricItem}>
                    <View style={styles.metricLabelRow}>
                        <Ionicons name="pin-outline" size={14} color={fixedColor} />
                        <Text style={styles.metricLabel}>固定支出</Text>
                    </View>
                    <Text style={[styles.metricValue, { color: fixedColor }]}>
                        ${formatNumber(totalFixedSpent)}
                    </Text>
                </View>
                <View style={styles.metricDividerV} />
                <View style={styles.metricItem}>
                    <View style={styles.metricLabelRow}>
                        <Ionicons name="wallet-outline" size={14} color={dailyColor} />
                        <Text style={styles.metricLabel}>日常已支出</Text>
                    </View>
                    <Text style={[styles.metricValue, { color: totalDailySpent > disposableDailyBudget ? colors.red : dailyColor }]}>
                        ${formatNumber(totalDailySpent)}
                    </Text>
                </View>
                <View style={styles.metricDividerV} />
                <View style={styles.metricItem}>
                    <View style={styles.metricLabelRow}>
                        <Ionicons name={dailyRemaining >= 0 ? 'sparkles-outline' : 'warning-outline'} size={14} color={dailyRemaining >= 0 ? colors.green : colors.red} />
                        <Text style={styles.metricLabel}>{dailyRemaining >= 0 ? '可用餘額' : '超支'}</Text>
                    </View>
                    <Text style={[styles.metricValue, {
                        color: dailyRemaining >= 0 ? colors.green : colors.red,
                    }]}>
                        ${formatNumber(Math.abs(dailyRemaining))}
                    </Text>
                </View>
            </View>
        </View>
    );
}

export default memo(BudgetSummaryCard);

const createStyles = (colors: AppColors) => StyleSheet.create({
    summaryCard: {
        backgroundColor: colors.surfaceContainer, ...withContinuousRadius(RADIUS.md), padding: 16,
        borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant, marginBottom: 6,
        overflow: 'hidden',
    },
    summaryCardAccent: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
    segBarContainer: { marginBottom: 14 },
    segBarTrack: {
        flexDirection: 'row', height: 10, backgroundColor: colors.divider,
        borderRadius: 5, overflow: 'hidden',
    },
    segBarFill: { height: '100%' },
    segLegendRow: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 8 },
    segLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    segLegendDot: { width: 8, height: 8, borderRadius: 4 },
    segLegendText: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
    metricsGrid: {
        flexDirection: 'row', alignItems: 'center',
        borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 12,
    },
    metricItem: { flex: 1, alignItems: 'center' },
    metricLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted, letterSpacing: -0.2 },
    metricLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
    metricValue: { fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
    metricDividerV: { width: 1, height: 32, backgroundColor: colors.divider },
});