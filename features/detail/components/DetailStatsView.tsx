import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, CATEGORY_COLORS, RADIUS } from '../../../theme';
import { formatInteger, formatNumber } from '../../../utils/format';
import type { TransformedRecord } from '../../../types';
import type { useAppTheme } from '../../../context/ThemeContext';
import { getRecordName } from './DetailRow';

export type DetailStatsStyles = ReturnType<typeof createStatsStyles>;

export function DetailStatsView({ records, onScroll, colors, statsStyles }: { records: TransformedRecord[], onScroll: (e: any) => void, colors: AppColors, statsStyles: DetailStatsStyles }) {
    const expenses = useMemo(() => records.filter(r => r['金額'] < 0), [records]);
    const incomes = useMemo(() => records.filter(r => r['金額'] > 0), [records]);

    const stats = useMemo(() => {
        const totalExp = expenses.reduce((s, r) => s + Math.abs(r['金額']), 0);
        const totalInc = incomes.reduce((s, r) => s + r['金額'], 0);
        const avgExp = expenses.length > 0 ? totalExp / expenses.length : 0;
        const maxExp = expenses.length > 0 ? Math.max(...expenses.map(r => Math.abs(r['金額']))) : 0;
        const maxExpRecord = expenses.find(r => Math.abs(r['金額']) === maxExp);
        return { totalExp, totalInc, avgExp, maxExp, maxExpRecord, expCount: expenses.length, incCount: incomes.length };
    }, [expenses, incomes]);

    // Category breakdown
    const categoryData = useMemo(() => {
        const catMap: { [key: string]: number } = {};
        expenses.forEach(r => {
            const cat = r['主類別'] || '未分類';
            catMap[cat] = (catMap[cat] || 0) + Math.abs(r['金額']);
        });
        return Object.entries(catMap)
            .map(([name, value]) => ({ name, value: Math.round(value) }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 8);
    }, [expenses]);

    const totalCategoryExpense = categoryData.reduce((s, c) => s + c.value, 0);

    // Merchant top 5
    const merchantData = useMemo(() => {
        const mMap: { [key: string]: number } = {};
        expenses.forEach(r => {
            const m = r['商家'] || '(無商家)';
            mMap[m] = (mMap[m] || 0) + Math.abs(r['金額']);
        });
        return Object.entries(mMap)
            .map(([name, value]) => ({ name, value: Math.round(value) }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);
    }, [expenses]);

    const maxMerchantValue = merchantData.length > 0 ? merchantData[0].value : 1;

    if (records.length === 0) {
        return (
            <View style={statsStyles.emptyView}>
                <Text style={statsStyles.emptyText}>無數據可分析</Text>
            </View>
        );
    }

    return (
        <ScrollView
            contentContainerStyle={{ paddingBottom: 60 }}
            onScroll={onScroll}
            scrollEventThrottle={16}
        >
            {/* Summary Stats Cards */}
            <View style={statsStyles.cardsRow}>
                <View style={[statsStyles.statCard, { backgroundColor: colors.primaryContainer }]}>
                    <Text style={statsStyles.statLabel}>筆數</Text>
                    <Text style={[statsStyles.statValue, { color: colors.primary }]}>{records.length}</Text>
                    <Text style={statsStyles.statSub}>{stats.expCount} 支出 · {stats.incCount} 收入</Text>
                </View>
                <View style={[statsStyles.statCard, { backgroundColor: colors.redLight }]}>
                    <Text style={statsStyles.statLabel}>平均支出</Text>
                    <Text style={[statsStyles.statValue, { color: colors.red }]}>${formatInteger(stats.avgExp)}</Text>
                    <Text style={statsStyles.statSub}>每筆</Text>
                </View>
            </View>

            {/* Max single expense */}
            {stats.maxExpRecord ? (
                <View style={statsStyles.maxCard}>
                    <View style={statsStyles.maxHeader}>
                        <Ionicons name="receipt-outline" size={20} color={colors.yellow} />
                        <Text style={statsStyles.maxTitle}>最大單筆支出</Text>
                    </View>
                    <View style={statsStyles.maxBody}>
                        <Text style={statsStyles.maxName} numberOfLines={1}>{getRecordName(stats.maxExpRecord)}</Text>
                        <Text style={statsStyles.maxAmount}>${formatNumber(stats.maxExp)}</Text>
                    </View>
                    <Text style={statsStyles.maxDate}>{stats.maxExpRecord['日期']}</Text>
                </View>
            ) : null}

            {/* Category Breakdown */}
            {categoryData.length > 0 ? (
                <View style={statsStyles.section}>
                    <Text style={statsStyles.sectionTitle}>支出類別分佈</Text>
                    {/* Distribution bar */}
                    <View style={statsStyles.distBar}>
                        {categoryData.map((cat, idx) => (
                            <View key={cat.name} style={{
                                width: `${totalCategoryExpense > 0 ? (cat.value / totalCategoryExpense) * 100 : 0}%` as any,
                                backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] as string,
                                height: '100%',
                            }} />
                        ))}
                    </View>
                    {categoryData.map((cat, idx) => {
                        const pct = totalCategoryExpense > 0 ? (cat.value / totalCategoryExpense) * 100 : 0;
                        return (
                            <View key={cat.name} style={statsStyles.catRow}>
                                <View style={statsStyles.catLeft}>
                                    <View style={[statsStyles.catDot, { backgroundColor: CATEGORY_COLORS[idx % CATEGORY_COLORS.length] as string }]} />
                                    <Text style={statsStyles.catName}>{cat.name}</Text>
                                </View>
                                <View style={statsStyles.catRight}>
                                    <Text style={statsStyles.catAmount}>${formatNumber(cat.value)}</Text>
                                    <Text style={statsStyles.catPct}>{pct.toFixed(1)}%</Text>
                                </View>
                            </View>
                        );
                    })}
                </View>
            ) : null}

            {/* Merchant Top 5 */}
            {merchantData.length > 0 ? (
                <View style={statsStyles.section}>
                    <Text style={statsStyles.sectionTitle}>商家排行 Top 5</Text>
                    {merchantData.map((m, idx) => {
                        const barWidth = (m.value / maxMerchantValue) * 100;
                        return (
                            <View key={m.name} style={statsStyles.merchantRow}>
                                <View style={statsStyles.merchantLeft}>
                                    <Text style={statsStyles.merchantRank}>{idx + 1}</Text>
                                    <Text style={statsStyles.merchantName} numberOfLines={1}>{m.name}</Text>
                                </View>
                                <View style={statsStyles.merchantBarContainer}>
                                    <View style={[statsStyles.merchantBar, { width: `${barWidth}%` as any }]} />
                                </View>
                                <Text style={statsStyles.merchantAmount}>${formatNumber(m.value)}</Text>
                            </View>
                        );
                    })}
                </View>
            ) : null}
        </ScrollView>
    );
}

export const createStatsStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) => StyleSheet.create({
    // Stats cards
    cardsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 },
    statCard: { flex: 1, padding: 16, borderRadius: RADIUS.md, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant, backgroundColor: colors.surfaceContainer },
    statLabel: { ...typography.caption, color: colors.textSecondary },
    statValue: { fontSize: 24, fontWeight: '800', marginTop: 6, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
    statSub: { ...typography.caption, marginTop: 4 },
    // Max
    maxCard: { marginHorizontal: 16, padding: 16, backgroundColor: colors.yellowLight, borderRadius: RADIUS.md, marginBottom: 20, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
    maxHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    maxIcon: { fontSize: 18 },
    maxTitle: { ...typography.subtitle, fontWeight: '700', color: colors.yellow },
    maxBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    maxName: { ...typography.body, fontWeight: '600', color: colors.textPrimary, flex: 1 },
    maxAmount: { fontSize: 18, fontWeight: '800', color: colors.red, letterSpacing: -0.5 },
    maxDate: { ...typography.caption, color: colors.textSecondary, marginTop: 6 },
    // Category
    section: { marginHorizontal: 16, marginBottom: 20, backgroundColor: colors.surfaceContainer, padding: 20, borderRadius: RADIUS.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
    sectionTitle: { ...typography.h3, marginBottom: 16 },
    distBar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: colors.surface, marginBottom: 16 },
    catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6 },
    catLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    catDot: { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
    catName: { ...typography.body, fontWeight: '500' },
    catRight: { flexDirection: 'row', alignItems: 'center' },
    catAmount: { ...typography.body, fontWeight: '700', marginRight: 10 },
    catPct: { ...typography.caption, width: 44, textAlign: 'right' },
    // Merchant
    merchantRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
    merchantLeft: { flexDirection: 'row', alignItems: 'center', width: 110 },
    merchantRank: { width: 20, ...typography.caption, fontWeight: '700', textAlign: 'center' },
    merchantName: { ...typography.body, fontWeight: '500', flex: 1 },
    merchantBarContainer: { flex: 1, height: 12, backgroundColor: colors.surface, borderRadius: 6, overflow: 'hidden', marginHorizontal: 10 },
    merchantBar: { height: '100%', backgroundColor: colors.primary, borderRadius: 6 },
    merchantAmount: { ...typography.body, fontWeight: '700', width: 75, textAlign: 'right' },
    // Empty
    emptyView: { alignItems: 'center', paddingVertical: 60 },
    emptyText: { ...typography.bodySm },
});

