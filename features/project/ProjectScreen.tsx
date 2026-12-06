import React, { useState, useMemo, useCallback, useRef, useEffect, memo } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, useWindowDimensions } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useIsFocused } from 'expo-router/react-navigation';
import { LineChart } from 'react-native-gifted-charts';
import { useNavigation } from 'expo-router/react-navigation';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useFinanceUI } from '../../context/FinanceUIContext';
import { type ProjectLifecycle } from '../../services/project/projectLifecycle';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { useSortKey } from '../../hooks/useSortKey';
import { useDateRange } from '../../hooks/useDateRange';
import { useDetailModal } from '../../hooks/useDetailModal';
import { AppColors, RADIUS } from '../../theme';
import { formatCompactAmount, formatNumber, formatYearMonthShort } from '../../utils/format';
import { useAppTheme } from '../../context/ThemeContext';
import { endOfMonth, startOfMonth } from '../../utils/dateUtils';
import { RangePageHeader } from '../../components/layout/PageDateHeader';
import HeaderActionButton from '../../components/layout/HeaderActionButton';
import { DetailModalHost } from '../detail';
import EmptyState from '../../components/ui/EmptyState';
import SheetHandle from '../../components/ui/SheetHandle';
import SortChips from '../../components/ui/SortChips';
import AccentListCard from '../../components/ui/AccentListCard';
import CompactSummaryBar from '../../components/ui/CompactSummaryBar';
import SectionHeader from '../../components/ui/SectionHeader';
import ProjectSettingsModal from './components/ProjectSettingsModal';
import { Ionicons } from '@expo/vector-icons';
import ModalBackdrop from '../../components/ui/ModalBackdrop';
import {
    buildProjectList,
    buildProjectPeriodDetail,
    buildTimelineProjects,
    clampProjectRangeEnd,
    computeProjectLifecycles,
    listExpenseCategories,
    type ProjectListItem,
    type ProjectSortKey,
} from './projectViewModel';

const projectKeyExtractor = (item: ProjectListItem) => item.name;

type SortKey = ProjectSortKey;


const PROJECT_SORT_OPTIONS: { key: string; label: string }[] = [
    { key: 'expense', label: '總花費' },
    { key: 'count', label: '記錄數' },
    { key: 'avg', label: '單筆平均' },
    { key: 'name', label: '名稱' },
];
/** 日常專案不進長期時間軸（自動門檻邏輯在 ProjectSettingsModal） */

const ProjectRow = memo(function ProjectRow({
    item,
    isLongTerm,
    onPress,
}: {
    item: ProjectListItem;
    isLongTerm: boolean;
    onPress: (name: string) => void;
}) {
    const meta: { icon?: React.ComponentProps<typeof Ionicons>['name']; text: string }[] = [
        { icon: 'documents-outline', text: `${item.recordCount} 筆` },
        { icon: 'analytics-outline', text: `平均 $${formatNumber(item.avgPerRecord)}` },
    ];
    if (isLongTerm) {
        meta.push({ icon: 'time-outline', text: '長期' });
    }
    return (
        <AccentListCard
            onPress={() => onPress(item.name)}
            title={item.name}
            amount={`$${formatNumber(item.totalExpense)}`}
            meta={meta}
            accessibilityLabel={`專案 ${item.name}，區間花費 ${item.totalExpense} 元`}
        />
    );
});

export default function ProjectScreen() {
    const { width: windowWidth } = useWindowDimensions();
    const sheetChartWidth = windowWidth - 56;
    const navigation = useNavigation();
    const { colors, isDark } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { records, recordIndex, ledgerEpoch } = useFinanceRecords();
    const {
        globalExcludeTravel,
        setGlobalExcludeTravel,
        budgetConfig,
        saveBudgetConfig,
        budgets,
        saveBudgets,
    } = useFinanceSettings();
    const isFocused = useIsFocused();
    const { pageAction, clearPageAction } = useFinanceUI();

    const { startDate, endDate, handleDateChange } = useDateRange(startOfMonth, endOfMonth);
    const { detailModal, openDetailModal, closeDetailModal } = useDetailModal();
    const [lifecycleModal, setLifecycleModal] = useState<ProjectLifecycle | null>(null);
    const [settingsVisible, setSettingsVisible] = useState(false);
    const { sortKey, activeKey, direction, handleSortChange } = useSortKey<SortKey>('expense_desc');
    const listRef = useRef<any>(null);

    React.useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => (
                <HeaderActionButton
                    icon="settings-outline"
                    onPress={() => setSettingsVisible(true)}
                    accessibilityLabel="專案與預算設定"
                />
            ),
        });
    }, [navigation]);

    useEffect(() => {
        if (!isFocused || pageAction?.kind !== 'project-settings') return;
        setSettingsVisible(true);
        clearPageAction();
    }, [isFocused, pageAction, clearPageAction]);

    const allLifecycles = useFocusedMemo(
        isFocused,
        () => computeProjectLifecycles(recordIndex.records, true),
        [ledgerEpoch, recordIndex],
    );

    const projectsData = useMemo(() => buildProjectList({
        records: recordIndex.records,
        recordIndex,
        startDate,
        endDate,
        globalExcludeTravel,
        sortKey,
    }), [ledgerEpoch, recordIndex, startDate, endDate, globalExcludeTravel, sortKey]);

    const totalExpenseAll = useMemo(
        () => projectsData.reduce((sum, p) => sum + p.totalExpense, 0),
        [projectsData]
    );

    const largeProjects = useMemo(
        () => buildTimelineProjects(allLifecycles, budgetConfig.timelineProjects),
        [allLifecycles, budgetConfig.timelineProjects],
    );

    const uniqueCategories = useMemo(
        () => listExpenseCategories(recordIndex.records),
        [ledgerEpoch, recordIndex],
    );

    const largeProjectNames = useMemo(
        () => new Set(largeProjects.map((l) => l.name)),
        [largeProjects]
    );

    useEffect(() => {
        if (projectsData.length > 0) {
            setTimeout(() => {
                listRef.current?.scrollToOffset({ offset: 0, animated: false });
            }, 10);
        }
    }, [sortKey, startDate, endDate]);

    /** 下方列表：一律開目前日期區間明細 */
    const openPeriodDetail = useCallback(
        (projectName: string) => {
            const data = buildProjectPeriodDetail(
                recordIndex.records,
                projectName,
                startDate,
                endDate,
                recordIndex,
            );
            setLifecycleModal(null);
            openDetailModal(`${projectName}（篩選區間）`, data);
        },
        [ledgerEpoch, recordIndex, startDate, endDate, openDetailModal]
    );

    /** 時間軸：點某月開該月明細 */
    const openMonthDetail = useCallback(
        (projectName: string, monthKey: string) => {
            // monthKey = YYYY-MM
            const [yStr, mStr] = monthKey.split('-');
            const y = parseInt(yStr, 10);
            const m = parseInt(mStr, 10) - 1;
            if (isNaN(y) || isNaN(m)) return;

            const monthStart = new Date(y, m, 1, 0, 0, 0, 0);
            const monthEnd = clampProjectRangeEnd(new Date(y, m + 1, 0, 23, 59, 59, 999));
            if (monthStart.getTime() > monthEnd.getTime()) return;

            const data = buildProjectPeriodDetail(
                recordIndex.records,
                projectName,
                monthStart,
                monthEnd,
                recordIndex,
            );

            setLifecycleModal(null);
            openDetailModal(`${projectName} · ${yStr}.${mStr}`, data);
        },
        [ledgerEpoch, recordIndex, openDetailModal]
    );

    const monthsNewestFirst = useMemo(() => {
        if (!lifecycleModal) return [];
        return [...lifecycleModal.monthlySpend].sort((a, b) => b.month.localeCompare(a.month));
    }, [lifecycleModal]);

    const monthChartData = useMemo(() => {
        if (!lifecycleModal || lifecycleModal.monthlySpend.length === 0) return [];
        // 圖表：左舊右新，方便看出趨勢
        const chronological = [...lifecycleModal.monthlySpend].sort((a, b) =>
            a.month.localeCompare(b.month)
        );
        const peak = Math.max(...chronological.map((m) => m.amount), 1);
        const name = lifecycleModal.name;
        return chronological.map((m) => {
            const isPeak = m.amount === peak && peak > 0;
            return {
                value: m.amount,
                label: formatYearMonthShort(m.month),
                dataPointText: formatCompactAmount(m.amount),
                textColor: colors.textMuted,
                textFontSize: 9,
                textShiftY: -10,
                dataPointColor: isPeak ? colors.red : colors.primary,
                dataPointRadius: isPeak ? 5 : 3,
                onPress: () => openMonthDetail(name, m.month),
            };
        });
    }, [lifecycleModal, colors, openMonthDetail]);

    const renderItem = useCallback(
        ({ item }: { item: ProjectListItem }) => (
            <ProjectRow
                item={item}
                isLongTerm={largeProjectNames.has(item.name)}
                onPress={openPeriodDetail}
            />
        ),
        [openPeriodDetail, largeProjectNames]
    );

    const listHeader = useMemo(
        () => (
            <View style={styles.listHeaderWrapper}>
                <CompactSummaryBar
                    items={[
                        { label: '總花費', value: `$${formatNumber(totalExpenseAll)}` },
                        {
                            label: '平均',
                            value: `$${
                                projectsData.length > 0
                                    ? formatNumber(totalExpenseAll / projectsData.length)
                                    : '0'
                            }`,
                        },
                    ]}
                />

                {largeProjects.length > 0 ? (
                    <View style={styles.lifeSection}>
                        <SectionHeader title="長期專案時間軸" style={styles.sectionHeader} />
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.lifeScroll}
                        >
                            {largeProjects.map((l) => (
                                <Pressable
                                    key={l.name}
                                    style={styles.lifeCard}
                                    onPress={() => setLifecycleModal(l)}
                                >
                                    <Text style={styles.lifeName} numberOfLines={1}>
                                        {l.name}
                                    </Text>
                                    <Text style={styles.lifeAmount}>
                                        ${formatNumber(l.totalExpense)}
                                    </Text>
                                    <Text style={styles.lifeMeta}>{l.monthSpan} 個月</Text>
                                </Pressable>
                            ))}
                        </ScrollView>
                    </View>
                ) : null}

                <SectionHeader title="專案支出" style={styles.sectionHeader} />

                <View style={styles.sortContainer}>
                    <SortChips
                        options={PROJECT_SORT_OPTIONS}
                        activeKey={activeKey}
                        direction={direction}
                        onChange={handleSortChange}
                    />
                </View>
            </View>
        ),
        [projectsData.length, totalExpenseAll, sortKey, largeProjects, styles]
    );

    return (
        <View style={styles.container}>
            <RangePageHeader
                startDate={startDate}
                endDate={endDate}
                onDateChange={handleDateChange}
                subLabel={`${projectsData.length} 個專案`}
            />

            <FlashList
                ref={listRef}
                data={projectsData}
                renderItem={renderItem}
                keyExtractor={projectKeyExtractor}
                ListHeaderComponent={listHeader}
                ListEmptyComponent={
                    <EmptyState
                        icon="folder-open-outline"
                        title="該期間無專案數據"
                        description="請試著切換頂部日期區間"
                    />
                }
                contentContainerStyle={styles.listContent}
                extraData={largeProjectNames}
            />

            <DetailModalHost modal={detailModal} onClose={closeDetailModal} />

            <Modal
                visible={!!lifecycleModal}
                transparent
                animationType="slide"
                onRequestClose={() => setLifecycleModal(null)}
            >
                <ModalBackdrop colors={colors} placement="bottom" isDark={isDark}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setLifecycleModal(null)} />
                    {lifecycleModal ? (
                        <View style={styles.lifeSheet}>
                            <SheetHandle />
                            <Text style={styles.lifeSheetTitle}>{lifecycleModal.name}</Text>
                            <Text style={styles.lifeSheetSub}>
                                {lifecycleModal.firstDate} – {lifecycleModal.lastDate} ·{' '}
                                {lifecycleModal.monthSpan} 個月 · {lifecycleModal.recordCount} 筆
                            </Text>
                            <Text style={styles.lifeSheetAmount}>
                                累計 ${formatNumber(lifecycleModal.totalExpense)}
                            </Text>

                            {monthChartData.length > 1 ? (
                                <View style={styles.chartWrap}>
                                    <Text style={styles.chartCaption}>月花費趨勢（點圖可看該月明細）</Text>
                                    <LineChart
                                        data={monthChartData}
                                        areaChart
                                        curved
                                        color={colors.primary}
                                        startFillColor={colors.primary}
                                        endFillColor={colors.primary}
                                        startOpacity={0.22}
                                        endOpacity={0.02}
                                        thickness={2.5}
                                        hideDataPoints={false}
                                        maxValue={
                                            Math.max(...monthChartData.map((d) => d.value), 1) * 1.25
                                        }
                                        noOfSections={3}
                                        spacing={Math.max(
                                            36,
                                            Math.min(56, (sheetChartWidth - 40) / Math.max(monthChartData.length - 1, 1))
                                        )}
                                        initialSpacing={16}
                                        endSpacing={28}
                                        scrollToEnd
                                        rulesColor={colors.divider}
                                        yAxisThickness={0}
                                        xAxisThickness={0}
                                        yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                        xAxisLabelTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                        width={sheetChartWidth}
                                        height={132}
                                        formatYLabel={(v) => formatCompactAmount(Number(v))}
                                    />
                                </View>
                            ) : null}

                            <Text style={styles.lifeSheetLabel}>月花費（新 → 舊）</Text>
                            <ScrollView style={styles.monthList} showsVerticalScrollIndicator={false}>
                                {monthsNewestFirst.map((m) => {
                                    const pct =
                                        lifecycleModal.totalExpense > 0
                                            ? Math.round((m.amount / lifecycleModal.totalExpense) * 100)
                                            : 0;
                                    const monthLabel =
                                        m.month.length >= 7
                                            ? `${m.month.slice(0, 4)}.${m.month.slice(5, 7)}`
                                            : m.month;
                                    return (
                                        <Pressable
                                            key={m.month}
                                            onPress={() => openMonthDetail(lifecycleModal.name, m.month)}
                                            accessibilityRole="button"
                                            accessibilityLabel={`${monthLabel} 花費 ${m.amount} 元`}
                                            android_ripple={{ color: colors.outlineVariant }}
                                            style={({ pressed }) => [pressed && { opacity: 0.75 }]}
                                        >
                                            {/* Android：橫向排版放內層 View，避免 Pressable flex 失效 */}
                                            <View style={styles.monthRow}>
                                                <Text style={styles.monthKey} numberOfLines={1}>
                                                    {monthLabel}
                                                </Text>
                                                <Text style={styles.monthAmt}>
                                                    ${formatNumber(m.amount)}
                                                </Text>
                                                <Text style={styles.monthPct}>{pct}%</Text>
                                                <Ionicons
                                                    name="chevron-forward"
                                                    size={16}
                                                    color={colors.textMuted}
                                                />
                                            </View>
                                        </Pressable>
                                    );
                                })}
                            </ScrollView>

                            <Pressable
                                style={styles.lifeDetailBtn}
                                onPress={() => openPeriodDetail(lifecycleModal.name)}
                            >
                                <Ionicons name="list-outline" size={18} color={colors.onPrimary} />
                                <Text style={styles.lifeDetailBtnText}>查看上方篩選區間明細</Text>
                            </Pressable>
                        </View>
                    ) : null}
                </ModalBackdrop>
            </Modal>

            {settingsVisible ? (
                <ProjectSettingsModal
                    visible
                    onClose={() => setSettingsVisible(false)}
                    config={budgetConfig}
                    onSaveConfig={saveBudgetConfig}
                    allRawRecords={records}
                    lifecycles={allLifecycles}
                    globalExcludeTravel={globalExcludeTravel}
                    onExcludeTravelChange={setGlobalExcludeTravel}
                    budgets={budgets}
                    onSaveBudgets={saveBudgets}
                    uniqueCategories={uniqueCategories}
                />
            ) : null}
        </View>
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.surface },
        listContent: { paddingHorizontal: 16, paddingBottom: 20 },
        listHeaderWrapper: { marginHorizontal: -16 },
        sectionHeader: { marginHorizontal: 16, marginTop: 22, marginBottom: 2 },
        sortContainer: { marginTop: 12, marginBottom: 0 },
        lifeSection: { marginTop: 4 },
        lifeScroll: { paddingHorizontal: 16, gap: 10, paddingTop: 10, paddingBottom: 4 },
        lifeCard: {
            minWidth: 112,
            backgroundColor: colors.surfaceContainer,
            borderRadius: RADIUS.md,
            padding: 14,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            minHeight: 88,
        },
        lifeName: { fontSize: 13, fontWeight: '700', color: colors.onSurfaceVariant, marginBottom: 4 },
        lifeAmount: { fontSize: 16, fontWeight: '800', color: colors.primary, fontVariant: ['tabular-nums'] },
        lifeMeta: { fontSize: 11, color: colors.onSurfaceVariant, marginTop: 4 },
        lifeSheet: {
            backgroundColor: colors.surfaceContainer,
            borderTopLeftRadius: RADIUS.sheet,
            borderTopRightRadius: RADIUS.sheet,
            paddingHorizontal: 20,
            paddingTop: 10,
            paddingBottom: 28,
            maxHeight: '82%',
        },

        lifeSheetTitle: { fontSize: 20, fontWeight: '800', color: colors.onSurface },
        lifeSheetSub: { fontSize: 13, color: colors.textMuted, marginTop: 6 },
        lifeSheetAmount: { fontSize: 28, fontWeight: '800', color: colors.primary, marginTop: 12 },
        chartWrap: {
            marginTop: 16,
            marginHorizontal: -4,
            paddingTop: 4,
            paddingBottom: 4,
        },
        chartCaption: {
            fontSize: 12,
            fontWeight: '600',
            color: colors.textMuted,
            marginBottom: 8,
            marginLeft: 4,
        },
        lifeSheetLabel: {
            fontSize: 13,
            fontWeight: '700',
            color: colors.textSecondary,
            marginTop: 14,
            marginBottom: 8,
        },
        monthList: { maxHeight: 180 },
        monthRow: {
            flexDirection: 'row',
            alignItems: 'center',
            width: '100%',
            paddingVertical: 12,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.divider,
            gap: 8,
        },
        monthKey: {
            flex: 1,
            fontSize: 15,
            fontWeight: '600',
            color: colors.textPrimary,
        },
        monthAmt: {
            fontSize: 15,
            fontWeight: '700',
            color: colors.textPrimary,
            textAlign: 'right',
        },
        monthPct: {
            fontSize: 13,
            fontWeight: '600',
            color: colors.textMuted,
            minWidth: 36,
            textAlign: 'right',
        },
        lifeDetailBtn: {
            marginTop: 16,
            backgroundColor: colors.primary,
            borderRadius: 12,
            minHeight: 48,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
        },
        lifeDetailBtnText: { color: colors.onPrimary, fontWeight: '800', fontSize: 15 },
    });
