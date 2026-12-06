import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, CATEGORY_COLORS } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { TravelProject } from '../../services/shared';
import DateCapsuleFilter from './DateCapsuleFilter';
import TravelOverviewTab from './TravelOverviewTab';
import TravelDayTab from './TravelDayTab';
import TravelAllListTab from './TravelAllListTab';
import TravelStoryStylePicker, { useTravelStoryShare } from './TravelStoryStylePicker';
import { buildCategoryBreakdown, formatDisplayRange } from './travelDetailFormat';

type DetailView =
    | { mode: 'overview' }
    | { mode: 'day'; date: string }
    | { mode: 'allList' };

interface TravelDetailScreenProps {
    project: TravelProject;
}

export default function TravelDetailScreen({ project }: TravelDetailScreenProps) {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const [view, setView] = useState<DetailView>({ mode: 'overview' });
    const storyShare = useTravelStoryShare();

    const tripName = project.name.replace(/^\d{6}-/, '');

    const spendingDates = useMemo(() => {
        const set = new Set(project.records.map((r) => r['日期']).filter(Boolean));
        return Array.from(set).sort();
    }, [project.records]);

    const dayTotals = useMemo(() => {
        const map = new Map<string, number>();
        project.records.forEach((r) => {
            const d = r['日期'];
            if (!d) return;
            map.set(d, (map.get(d) || 0) + Math.abs(r['金額']));
        });
        return map;
    }, [project.records]);

    const peakDay = useMemo(() => {
        let bestDate = '';
        let bestAmount = 0;
        dayTotals.forEach((amount, date) => {
            if (amount > bestAmount) {
                bestAmount = amount;
                bestDate = date;
            }
        });
        return bestDate ? { date: bestDate, amount: Math.round(bestAmount) } : null;
    }, [dayTotals]);

    const selectedCapsuleDate = view.mode === 'day' ? view.date : null;

    const dayRecords = useMemo(() => {
        if (view.mode !== 'day') return [];
        return [...project.records]
            .filter((r) => r['日期'] === view.date)
            .sort((a, b) => Math.abs(b['金額']) - Math.abs(a['金額']));
    }, [project.records, view]);

    const dayTotal = useMemo(
        () => dayRecords.reduce((s, r) => s + Math.abs(r['金額']), 0),
        [dayRecords],
    );

    const dayCategories = useMemo(() => buildCategoryBreakdown(dayRecords), [dayRecords]);

    const allListGroups = useMemo(() => {
        const groups: { date: string; total: number; records: typeof project.records }[] = [];
        const byDate = new Map<string, typeof project.records>();
        project.records.forEach((r) => {
            const d = r['日期'] || '';
            if (!byDate.has(d)) byDate.set(d, []);
            byDate.get(d)!.push(r);
        });
        Array.from(byDate.keys())
            .sort()
            .forEach((date) => {
                const records = [...(byDate.get(date) || [])].sort(
                    (a, b) => Math.abs(b['金額']) - Math.abs(a['金額']),
                );
                const total = records.reduce((s, r) => s + Math.abs(r['金額']), 0);
                groups.push({ date, total: Math.round(total), records });
            });
        return groups;
    }, [project.records]);

    const categoryPie = useMemo(() => {
        const total = project.categoryBreakdown.reduce((s, c) => s + c.amount, 0);
        return project.categoryBreakdown.map((c, i) => ({
            ...c,
            color: CATEGORY_COLORS[i % CATEGORY_COLORS.length] as string,
            pct: total > 0 ? Math.round((c.amount / total) * 100) : 0,
            value: c.amount,
        }));
    }, [project.categoryBreakdown]);

    const topExpenses = useMemo(
        () =>
            [...project.records]
                .sort((a, b) => Math.abs(b['金額']) - Math.abs(a['金額']))
                .slice(0, 5),
        [project.records],
    );

    const goOverview = useCallback(() => setView({ mode: 'overview' }), []);
    const goDay = useCallback((date: string) => setView({ mode: 'day', date }), []);
    const goAllList = useCallback(() => setView({ mode: 'allList' }), []);

    const maxExpense = project.maxSingleExpense;

    return (
        <View style={[styles.root, { paddingTop: insets.top }]}>
            <View style={styles.header}>
                <Pressable
                    onPress={() => router.back()}
                    style={({ pressed }) => [styles.backBtn, pressed ? { opacity: 0.7 } : null]}
                    accessibilityRole="button"
                    accessibilityLabel="返回"
                    hitSlop={8}
                >
                    <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
                </Pressable>
                <View style={styles.headerCenter}>
                    <View style={styles.titleRow}>
                        <Ionicons name="airplane" size={18} color={colors.primary} />
                        <Text style={styles.title} numberOfLines={1}>{tripName}</Text>
                    </View>
                    <Text style={styles.subtitle}>
                        {formatDisplayRange(project.startDate, project.endDate)} · {project.durationDays} 天
                    </Text>
                </View>
                <View style={styles.backBtnPlaceholder} />
            </View>

            <DateCapsuleFilter
                dates={spendingDates}
                selectedDate={selectedCapsuleDate}
                onSelectAll={goOverview}
                onSelectDate={goDay}
            />

            {view.mode === 'allList' ? (
                <TravelAllListTab
                    groups={allListGroups}
                    onBackToOverview={goOverview}
                    bottomInset={insets.bottom}
                />
            ) : (
                <ScrollView
                    style={styles.scroll}
                    contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 28 }]}
                    showsVerticalScrollIndicator={false}
                >
                    {view.mode === 'overview' ? (
                        <TravelOverviewTab
                            project={project}
                            spendingDayCount={spendingDates.length}
                            peakDay={peakDay}
                            categoryPie={categoryPie}
                            topExpenses={topExpenses}
                            maxExpense={maxExpense}
                            savingStory={storyShare.savingStory}
                            onPeakDayPress={goDay}
                            onMaxExpensePress={goDay}
                            onRankPress={goDay}
                            onViewAllList={goAllList}
                            onSaveStory={storyShare.openStylePicker}
                        />
                    ) : null}

                    {view.mode === 'day' ? (
                        <TravelDayTab
                            date={view.date}
                            total={dayTotal}
                            count={dayRecords.length}
                            categories={dayCategories}
                            records={dayRecords}
                        />
                    ) : null}
                </ScrollView>
            )}

            <TravelStoryStylePicker
                project={project}
                tripName={tripName}
                bottomInset={insets.bottom}
                share={storyShare}
            />
        </View>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) =>
    StyleSheet.create({
        root: { flex: 1, backgroundColor: colors.surface },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 8,
            paddingVertical: 8,
        },
        backBtn: {
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
        },
        backBtnPlaceholder: { width: 40 },
        headerCenter: { flex: 1, alignItems: 'center' },
        titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
        title: { ...typography.h3, fontWeight: '800', color: colors.textPrimary, maxWidth: '85%' },
        subtitle: { fontSize: 13, fontWeight: '500', marginTop: 2, color: colors.textMuted },
        scroll: { flex: 1 },
        scrollContent: { paddingHorizontal: 16, gap: 12, alignItems: 'stretch' },
    });