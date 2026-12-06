import React, { useMemo, useState, useCallback } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TravelProject } from '../../../services/travel/travelAggregate';
import DateCapsuleFilter from './DateCapsuleFilter';
import TravelOverviewTab from './TravelOverviewTab';
import TravelDayTab from './TravelDayTab';
import TravelAllListTab from './TravelAllListTab';
import TravelStoryStylePicker, { useTravelStoryShare } from './TravelStoryStylePicker';
import { formatDisplayRange } from './travelDetailFormat';
import {
    type TravelDetailView,
    buildTravelAllListGroups,
    buildTravelCategoryPie,
    buildTravelDayTotals,
    buildTravelDayViewModel,
    buildTravelSpendingDates,
    buildTravelTopExpenses,
    findTravelPeakDay,
} from '../travelDetailViewModel';

interface TravelDetailScreenProps {
    project: TravelProject;
}

export default function TravelDetailScreen({ project }: TravelDetailScreenProps) {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const [view, setView] = useState<TravelDetailView>({ mode: 'overview' });
    const storyShare = useTravelStoryShare();

    const tripName = project.name.replace(/^\d{6}-/, '');

    const spendingDates = useMemo(
        () => buildTravelSpendingDates(project.records),
        [project.records],
    );

    const peakDay = useMemo(
        () => findTravelPeakDay(buildTravelDayTotals(project.records)),
        [project.records],
    );

    const selectedCapsuleDate = view.mode === 'day' ? view.date : null;

    const dayView = useMemo(() => {
        if (view.mode !== 'day') return null;
        return buildTravelDayViewModel(project.records, view.date);
    }, [project.records, view]);

    const allListGroups = useMemo(
        () => buildTravelAllListGroups(project.records),
        [project.records],
    );

    const categoryPie = useMemo(
        () => buildTravelCategoryPie(project.categoryBreakdown),
        [project.categoryBreakdown],
    );

    const topExpenses = useMemo(
        () => buildTravelTopExpenses(project.records),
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

                    {view.mode === 'day' && dayView ? (
                        <TravelDayTab
                            date={view.date}
                            total={dayView.dayTotal}
                            count={dayView.dayRecords.length}
                            categories={dayView.dayCategories}
                            records={dayView.dayRecords}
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