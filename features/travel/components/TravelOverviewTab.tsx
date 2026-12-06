import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PieChart } from 'react-native-gifted-charts';
import { AppColors, RADIUS, SHADOWS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TransformedRecord } from '../../../types';
import { TravelProject } from '../../../services/travel/travelAggregate';
import { formatCapsuleDateLabel } from './DateCapsuleFilter';
import TravelHighlightCard from './TravelHighlightCard';
import TravelRankingCard from './TravelRankingCard';
import { formatNT, getRankLabel } from './travelDetailFormat';

interface TravelOverviewTabProps {
    project: TravelProject;
    spendingDayCount: number;
    peakDay: { date: string; amount: number } | null;
    categoryPie: { category: string; amount: number; color: string; pct: number; value: number }[];
    topExpenses: TransformedRecord[];
    maxExpense: TransformedRecord | null;
    savingStory: boolean;
    onPeakDayPress: (date: string) => void;
    onMaxExpensePress: (date: string) => void;
    onRankPress: (date: string) => void;
    onViewAllList: () => void;
    onSaveStory: () => void;
}

export default function TravelOverviewTab({
    project,
    spendingDayCount,
    peakDay,
    categoryPie,
    topExpenses,
    maxExpense,
    savingStory,
    onPeakDayPress,
    onMaxExpensePress,
    onRankPress,
    onViewAllList,
    onSaveStory,
}: TravelOverviewTabProps) {
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);

    const categoryChartData = useMemo(
        () => categoryPie.map((c) => ({ value: c.value, color: c.color })),
        [categoryPie],
    );

    return (
        <>
            <View style={[styles.card, SHADOWS.sm]}>
                <Text style={styles.cardLabel}>我的總花費</Text>
                <Text style={styles.heroAmount}>{formatNT(project.totalExpense)}</Text>
            </View>

            <View style={styles.statsRow}>
                <View style={[styles.statCard, SHADOWS.sm]}>
                    <Ionicons name="receipt-outline" size={18} color={colors.primary} />
                    <Text style={styles.statValue}>{project.records.length}</Text>
                    <Text style={styles.statLabel}>筆消費</Text>
                </View>
                <View style={[styles.statCard, SHADOWS.sm]}>
                    <Ionicons name="calendar-outline" size={18} color={colors.primary} />
                    <Text style={styles.statValue}>{spendingDayCount}</Text>
                    <Text style={styles.statLabel}>天有消費</Text>
                </View>
                <View style={[styles.statCard, SHADOWS.sm]}>
                    <Ionicons name="trending-up-outline" size={18} color={colors.green} />
                    <Text style={styles.statValueSm}>{formatNT(project.dailyAvg)}</Text>
                    <Text style={styles.statLabel}>行程日均</Text>
                </View>
            </View>

            {maxExpense ? (
                <TravelHighlightCard
                    title="最大筆消費"
                    icon="trophy"
                    iconColor={colors.yellow}
                    primary={getRankLabel(maxExpense)}
                    secondary={`${maxExpense['日期'].replace(/\//g, '-')}${maxExpense['主類別'] ? ` · ${maxExpense['主類別']}` : ''}`}
                    amount={formatNT(Math.abs(maxExpense['金額']))}
                    colors={colors}
                    onPress={() => onMaxExpensePress(maxExpense['日期'])}
                />
            ) : null}

            {peakDay ? (
                <TravelHighlightCard
                    title="花最多的一天"
                    icon="calendar"
                    iconColor={colors.red}
                    primary={formatCapsuleDateLabel(peakDay.date)}
                    amount={formatNT(peakDay.amount)}
                    colors={colors}
                    onPress={() => onPeakDayPress(peakDay.date)}
                />
            ) : null}

            {categoryPie.length > 0 ? (
                <View style={[styles.card, SHADOWS.sm]}>
                    <Text style={styles.sectionTitle}>分類支出</Text>
                    <View style={styles.categoryRow}>
                        <PieChart
                            data={categoryChartData}
                            donut
                            innerRadius={42}
                            radius={68}
                            centerLabelComponent={() => (
                                <View style={styles.pieCenter}>
                                    <Text style={styles.pieCenterAmount}>
                                        {project.totalExpense >= 1000
                                            ? `${Math.round(project.totalExpense / 1000)}k`
                                            : String(project.totalExpense)}
                                    </Text>
                                    <Text style={styles.pieCenterSub}>總計</Text>
                                </View>
                            )}
                        />
                        <View style={styles.legend}>
                            {categoryPie.map((c) => (
                                <View key={c.category} style={styles.legendItem}>
                                    <View style={[styles.legendDot, { backgroundColor: c.color }]} />
                                    <View style={styles.legendTextCol}>
                                        <Text style={styles.legendName} numberOfLines={1}>{c.category}</Text>
                                        <Text style={styles.legendPct}>{c.pct}%</Text>
                                    </View>
                                    <Text style={styles.legendAmount}>{formatNT(c.amount)}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                </View>
            ) : null}

            {topExpenses.length > 0 ? (
                <TravelRankingCard
                    title="花費排名"
                    records={topExpenses}
                    onPressItem={(r) => onRankPress(r['日期'])}
                />
            ) : null}

            <Pressable
                onPress={onViewAllList}
                style={({ pressed }) => [styles.card, styles.viewAllCard, SHADOWS.sm, pressed ? { opacity: 0.9 } : null]}
                accessibilityRole="button"
                accessibilityLabel="查看全部明細"
            >
                <View style={styles.viewAllInner}>
                    <View style={styles.viewAllIconWrap}>
                        <Ionicons name="list-outline" size={18} color={colors.primary} />
                    </View>
                    <Text style={styles.viewAllText}>查看全部明細</Text>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>
            </Pressable>

            <Pressable
                onPress={onSaveStory}
                disabled={savingStory}
                style={({ pressed }) => [
                    styles.card,
                    styles.saveStoryCard,
                    SHADOWS.sm,
                    pressed || savingStory ? { opacity: 0.9 } : null,
                ]}
                accessibilityRole="button"
                accessibilityLabel="儲存圖片分享限時動態"
            >
                <View style={styles.viewAllInner}>
                    <View style={styles.viewAllIconWrap}>
                        {savingStory ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <Ionicons name="image-outline" size={18} color={colors.primary} />
                        )}
                    </View>
                    <Text style={styles.viewAllText}>
                        {savingStory ? '產生限時動態圖…' : '儲存圖片'}
                    </Text>
                    <Text style={styles.saveStoryHint}>選風格</Text>
                </View>
            </Pressable>
        </>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) =>
    StyleSheet.create({
        card: {
            backgroundColor: colors.surfaceContainer,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: 16,
            ...withContinuousRadius(RADIUS.lg),
        },
        cardLabel: { ...typography.bodySm, color: colors.textSecondary, fontWeight: '600' },
        heroAmount: {
            fontSize: 32,
            fontWeight: '800',
            color: colors.textPrimary,
            letterSpacing: -0.5,
            marginTop: 8,
            textAlign: 'center',
        },
        statsRow: { flexDirection: 'row', gap: 8 },
        statCard: {
            flex: 1,
            backgroundColor: colors.surfaceContainer,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            paddingVertical: 14,
            paddingHorizontal: 8,
            alignItems: 'center',
            gap: 4,
            ...withContinuousRadius(RADIUS.md),
        },
        statValue: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
        statValueSm: { fontSize: 13, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
        statLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '600' },
        sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 },
        categoryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
        pieCenter: { alignItems: 'center' },
        pieCenterAmount: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
        pieCenterSub: { fontSize: 11, color: colors.textMuted, fontWeight: '600' },
        legend: { flex: 1, gap: 8 },
        legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
        legendDot: { width: 8, height: 8, borderRadius: 4 },
        legendTextCol: { flex: 1, minWidth: 0 },
        legendName: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
        legendPct: { fontSize: 11, color: colors.textMuted, fontWeight: '500' },
        legendAmount: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
        viewAllCard: {
            paddingVertical: 14,
        },
        viewAllInner: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
        },
        viewAllIconWrap: {
            width: 32,
            height: 32,
            borderRadius: 16,
            backgroundColor: colors.primaryContainer,
            alignItems: 'center',
            justifyContent: 'center',
        },
        viewAllText: {
            flex: 1,
            fontSize: 15,
            fontWeight: '700',
            color: colors.textPrimary,
        },
        saveStoryCard: {
            paddingVertical: 14,
        },
        saveStoryHint: {
            fontSize: 12,
            fontWeight: '700',
            color: colors.textMuted,
        },
    });