import React, { useMemo, useState, useCallback } from 'react';
import { formatNumber } from '../utils/format';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { PieChart } from 'react-native-gifted-charts';
import { AccountsSummaryMap } from '../types';
import { AppColors, SHADOWS, CATEGORY_COLORS } from '../theme';
import { useAppTheme } from '../context/ThemeContext';
import SegmentedControl from './ui/SegmentedControl';


const CHART_TYPE_OPTIONS: { value: 'asset' | 'liability'; label: string }[] = [
    { value: 'asset', label: '資產' },
    { value: 'liability', label: '負債' },
];

interface CategoryPieChartProps {
    accountsSummary: AccountsSummaryMap;
    accountCategories: { [key: string]: string[] };
}

function getCategoryForAccount(accountName: string, accountCategories: { [key: string]: string[] }): string {
    for (const [category, accounts] of Object.entries(accountCategories)) {
        if (accounts.includes(accountName)) return category;
    }
    return '其他';
}

export default function CategoryPieChart({ accountsSummary, accountCategories }: CategoryPieChartProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [chartType, setChartType] = useState<'asset' | 'liability'>('asset');

    const pieData = useMemo(() => {
        const categoryBalances: { [key: string]: number } = {};
        for (const accountName in accountsSummary) {
            const category = getCategoryForAccount(accountName, accountCategories);
            categoryBalances[category] = (categoryBalances[category] || 0) + accountsSummary[accountName].balance;
        }

        return Object.entries(categoryBalances)
            .filter(([, balance]) => (chartType === 'asset' ? balance > 0 : balance < 0))
            .map(([name, value], index) => ({
                name,
                value: Math.round(chartType === 'asset' ? value : Math.abs(value)),
                color: CATEGORY_COLORS[index % CATEGORY_COLORS.length] as string,
            }))
            .sort((a, b) => b.value - a.value);
    }, [accountsSummary, accountCategories, chartType]);

    const totalValue = useMemo(() => pieData.reduce((sum, d) => sum + d.value, 0), [pieData]);

    // 圖表只吃 value/color；保持參考穩定，避免每次 render 重新量測與重播動畫。
    const chartData = useMemo(
        () => pieData.map((d) => ({ value: d.value, color: d.color })),
        [pieData],
    );

    return (
        <Animated.View entering={FadeInDown.delay(600).springify()} style={[styles.container, SHADOWS.sm]}>
            <View style={styles.header}>
                <Text style={styles.title}>各分組佔比</Text>
                <SegmentedControl
                    options={CHART_TYPE_OPTIONS}
                    value={chartType}
                    onChange={setChartType}
                    accessibilityLabel="圖表類型"
                />
            </View>

            {pieData.length > 0 ? (
                <>
                    <View style={styles.chartCenter}>
                        <PieChart
                            data={chartData}
                            donut
                            innerRadius={50}
                            radius={80}
                            centerLabelComponent={() => (
                                <View style={styles.centerLabel}>
                                    <Text style={styles.centerLabelTotal}>${(totalValue / 1000).toFixed(0)}k</Text>
                                    <Text style={styles.centerLabelSub}>{chartType === 'asset' ? '資產' : '負債'}</Text>
                                </View>
                            )}
                        />
                    </View>

                    {/* Legend */}
                    <View style={styles.legend}>
                        {pieData.map((item) => {
                            const pct = totalValue > 0 ? ((item.value / totalValue) * 100).toFixed(1) : '0';
                            return (
                                <View key={item.name} style={styles.legendItem}>
                                    <View style={styles.legendLeft}>
                                        <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                                        <Text style={styles.legendName}>{item.name}</Text>
                                    </View>
                                    <View style={styles.legendRight}>
                                        <Text style={[styles.legendAmount, { color: chartType === 'asset' ? colors.primary : colors.red }]}>
                                            ${formatNumber(item.value)}
                                        </Text>
                                        <Text style={styles.legendPct}>{pct}%</Text>
                                    </View>
                                </View>
                            );
                        })}
                        <View style={styles.legendTotal}>
                            <Text style={styles.legendTotalLabel}>總額</Text>
                            <Text style={[styles.legendTotalValue, { color: chartType === 'asset' ? colors.primary : colors.red }]}>
                                ${formatNumber(totalValue)}
                            </Text>
                        </View>
                    </View>
                </>
            ) : (
                <View style={styles.emptyView}>
                    <Text style={styles.emptyText}>暫無{chartType === 'asset' ? '資產' : '負債'}數據</Text>
                </View>
            )}
        </Animated.View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    container: { backgroundColor: colors.surfaceContainer, marginHorizontal: 16, marginTop: 16, borderRadius: 24, padding: 20, borderWidth: 1, borderColor: colors.divider },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    title: { fontSize: 18, fontWeight: '700', color: colors.textPrimary, letterSpacing: -0.3 },
    toggleRow: { flexDirection: 'row', gap: 6, backgroundColor: colors.surface, padding: 4, borderRadius: 16, borderWidth: 1, borderColor: colors.divider },
    toggleBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12 },
    toggleAsset: { backgroundColor: colors.green, ...SHADOWS.sm },
    toggleLiability: { backgroundColor: colors.red, ...SHADOWS.sm },
    toggleText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
    // Chart
    chartCenter: { alignItems: 'center', marginBottom: 20 },
    centerLabel: { alignItems: 'center' },
    centerLabelTotal: { fontSize: 22, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.5 },
    centerLabelSub: { fontSize: 12, color: colors.textMuted, marginTop: 2, fontWeight: '600' },
    // Legend
    legend: { gap: 8, marginTop: 4 },
    legendItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 4, backgroundColor: colors.surface, borderRadius: 12 },
    legendLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, marginLeft: 8 },
    legendDot: { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
    legendName: { fontSize: 14, color: colors.textPrimary, fontWeight: '500' },
    legendRight: { flexDirection: 'row', alignItems: 'center', marginRight: 8 },
    legendAmount: { fontSize: 14, fontWeight: '700', marginRight: 10 },
    legendPct: { fontSize: 12, color: colors.textMuted, width: 44, textAlign: 'right', fontWeight: '500' },
    legendTotal: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 16, marginTop: 8, paddingHorizontal: 12 },
    legendTotalLabel: { fontSize: 15, fontWeight: '700', color: colors.textSecondary },
    legendTotalValue: { fontSize: 18, fontWeight: '800' },
    // Empty
    emptyView: { alignItems: 'center', paddingVertical: 40 },
    emptyText: { color: colors.textMuted, fontSize: 15, fontWeight: '500' },
});
