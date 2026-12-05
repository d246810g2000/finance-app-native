
import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, Modal, TouchableWithoutFeedback, useWindowDimensions } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { BarChart, LineChartBicolor } from 'react-native-gifted-charts';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS, ASSET_CLASSES } from '../../constants';
import { TransformedRecord } from '../../types';
import { SHADOWS, RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import DateRangeSelector from '../../components/DateRangeSelector';
import { endOfMonth, startOfMonth } from '../../utils/dateUtils';
import { formatInteger, formatNumber } from '../../utils/format';
import DetailModal from '../../components/DetailModal';
import AccountDetailModal from '../../components/AccountDetailModal';
import SegmentedControl from '../../components/ui/SegmentedControl';
import IconCircle from '../../components/ui/IconCircle';
import ModalBackdrop from '../../components/ui/ModalBackdrop';
import EmptyState from '../../components/ui/EmptyState';
import SheetHeader from '../../components/ui/SheetHeader';
import PageChrome from '../../components/layout/PageChrome';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useIsFocused } from 'expo-router/react-navigation';
import { buildHistoricalPeriods } from '../../viewModels/assetViewModel';
import { buildAccountTableData, buildDashboardAggregation, buildKpiRecords } from '../../viewModels/dashboardViewModel';
import AccountSettingsModal from '../../components/account/AccountSettingsModal';
import { useBottomSheetSwipe } from '../../components/ui/useBottomSheetSwipe';
import BottomSheetGestureWrapper from '../../components/ui/BottomSheetGestureWrapper';
import { useRouter } from 'expo-router';
import { useFinanceUI } from '../../context/FinanceUIContext';
import { SummaryCard } from '../../components/dashboard/SummaryCard';
import { ScopeNote } from '../../components/dashboard/ScopeNote';
import { AccountRatioPanel } from '../../components/dashboard/AccountRatioPanel';
import { AccountGroupCard } from '../../components/dashboard/AccountTree';
import { createDashboardStyles } from '../../components/dashboard/dashboardStyles';
import type { AccountViewType } from '../../components/dashboard/types';

export default function DashboardScreen() {
    const { width: windowWidth } = useWindowDimensions();
    const { records, recordIndex } = useFinanceRecords();
    const { budgetConfig, excludedAccounts, saveExcludedAccounts } = useFinanceSettings();
    const { colors, typography, assetClassColors } = useAppTheme();
    const isFocused = useIsFocused();
    const { pageAction, clearPageAction } = useFinanceUI();
    const styles = useMemo(() => createDashboardStyles(colors), [colors]);
    const navigation = useNavigation();
    const router = useRouter();
    const [accountViewType, setAccountViewType] = useState<AccountViewType>('personal');
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set(Object.keys(ASSET_CLASSES)));
    const [expandedSubGroups, setExpandedSubGroups] = useState<Record<string, boolean>>({});
    const [showRatioView, setShowRatioView] = useState(false);

    const [isAccountSettingsVisible, setIsAccountSettingsVisible] = useState(false);

    React.useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => (
                <Pressable
                    onPress={() => setIsAccountSettingsVisible(true)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={({ pressed }) => [{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.5 }]}
                    accessibilityRole="button"
                    accessibilityLabel="帳戶顯示設定"
                >
                    <Ionicons name="settings-outline" size={22} color={colors.textSecondary} />
                </Pressable>
            ),
        });
    }, [navigation, colors.textSecondary]);

    useEffect(() => {
        if (!isFocused || pageAction?.kind !== 'account-settings') return;
        setIsAccountSettingsVisible(true);
        clearPageAction();
    }, [isFocused, pageAction, clearPageAction]);

    const toggleGroup = useCallback((groupName: string) => {
        setCollapsedGroups(prev => {
            const next = new Set(prev);
            if (next.has(groupName)) {
                next.delete(groupName);
            } else {
                next.add(groupName);
            }
            return next;
        });
    }, []);

    const toggleSubGroup = useCallback((subGroupId: string) => {
        setExpandedSubGroups(prev => ({
            ...prev,
            [subGroupId]: !prev[subGroupId]
        }));
    }, []);

    const [startDate, setStartDate] = useState(() => startOfMonth());
    const [endDate, setEndDate] = useState(() => endOfMonth());

    const [detailModal, setDetailModal] = useState<{
        visible: boolean; title: string; data: TransformedRecord[]; subtitle?: string;
    }>({ visible: false, title: '', data: [] });

    const [accountDetailModal, setAccountDetailModal] = useState<{
        visible: boolean; accountName: string;
    }>({ visible: false, accountName: '' });

    const accountFilter = useMemo(() => {
        if (accountViewType === 'personal') return PERSONAL_ACCOUNTS;
        if (accountViewType === 'shared') return SHARED_ACCOUNTS;
        return null;
    }, [accountViewType]);

    const durationInDays = useMemo(() => {
        const diffTime = new Date(endDate).getTime() - new Date(startDate).getTime();
        return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    }, [startDate, endDate]);

    const { aggregatedSummary, dailyTrend, periodSummary, previousPeriodSummary } = useFocusedMemo(
        isFocused,
        () => buildDashboardAggregation({
            records,
            startDate,
            endDate,
            accountFilter,
            excludedAccounts,
            splitProjects: budgetConfig.splitProjects,
        }),
        [records, startDate, endDate, accountFilter, excludedAccounts, budgetConfig.splitProjects],
    );

    const currentSavingsRate = periodSummary.totalIncome > 0
        ? ((periodSummary.totalIncome - periodSummary.totalExpense) / periodSummary.totalIncome) * 100 : 0;
    const prevSavingsRate = previousPeriodSummary.totalIncome > 0
        ? ((previousPeriodSummary.totalIncome - previousPeriodSummary.totalExpense) / previousPeriodSummary.totalIncome) * 100 : 0;

    const handleDateChange = useCallback((start: Date, end: Date) => {
        setStartDate(start);
        setEndDate(end);
    }, []);

    const handleSummaryCardClick = useCallback((type: 'income' | 'expense') => {
        const transformed = buildKpiRecords({
            records,
            startDate,
            endDate,
            accountFilter,
            excludedAccounts,
            splitProjects: budgetConfig.splitProjects,
            kind: type,
        });
        const splitNote = budgetConfig.splitProjects && budgetConfig.splitProjects.length > 0
            ? '；共同專案以 50% 顯示'
            : '';
        setDetailModal({
            visible: true,
            title: `${type === 'income' ? '收入' : '支出'}明細`,
            data: transformed,
            subtitle: type === 'income'
                ? `已排除代付回款、期初與轉帳${splitNote}`
                : `已排除代付與轉帳${splitNote}`,
        });
    }, [records, startDate, endDate, accountFilter, excludedAccounts, budgetConfig.splitProjects]);

    const handleAccountClick = useCallback((accountName: string) => {
        setAccountDetailModal({ visible: true, accountName });
    }, []);

    const openAccountInvestment = useCallback((accountName: string) => {
        setAccountDetailModal(prev => ({ ...prev, visible: false }));
        router.push({ pathname: '/investment', params: { account: accountName } });
    }, [router]);

    const [savingsModalVisible, setSavingsModalVisible] = useState(false);
    const [balanceModalVisible, setBalanceModalVisible] = useState(false);
    const balanceSwipe = useBottomSheetSwipe(() => setBalanceModalVisible(false), balanceModalVisible);
    const savingsSwipe = useBottomSheetSwipe(() => setSavingsModalVisible(false), savingsModalVisible);

    // Calculate 12 periods of history for Savings Rate & Asset Trend modals
    const past12PeriodsData = useMemo(() => {
        if (!savingsModalVisible && !balanceModalVisible) return [];
        return buildHistoricalPeriods({
            records,
            recordIndex,
            startDate,
            endDate,
            durationInDays,
            enabled: true,
            accountFilter,
            endBalance: periodSummary.totalBalance,
            splitProjects: budgetConfig.splitProjects,
        });


    }, [savingsModalVisible, balanceModalVisible, records, recordIndex, startDate, endDate, durationInDays, accountFilter, periodSummary.totalBalance, budgetConfig.splitProjects]);

    /**
     * 預估卡的起點是「實際總餘額」，所以成長率也必須用實際淨流（cashNet）。
     * 12 期的長度跟著日期範圍變，一律換算成「每月」再乘 6／12／60，
     * 否則選 7 天時「半年後」其實只是 42 天後。
     */
    const wealthProjection = useMemo(() => {
        if (past12PeriodsData.length === 0) return null;
        const days = Math.max(1, durationInDays) * past12PeriodsData.length;
        const cashTotal = past12PeriodsData.reduce((sum, item) => sum + item.cashNet, 0);
        const shareTotal = past12PeriodsData.reduce((sum, item) => sum + item.net, 0);
        return {
            monthlyCash: (cashTotal / days) * 30,
            monthlyShare: (shareTotal / days) * 30,
        };
    }, [durationInDays, past12PeriodsData]);

    const accountTableData = useMemo(
        () => buildAccountTableData(aggregatedSummary, collapsedGroups),
        [aggregatedSummary, collapsedGroups],
    );

    const accountCategoryIcons: Record<string, string> = {
        '現金': '💵', '銀行': '🏦', '信用卡': '💳', '儲值卡': '🪪', '證券戶': '📈', '其他': '📦',
    };

    if (records.length === 0) {
        return (
            <View style={styles.emptyContainer}>
                <EmptyState
                    icon="stats-chart-outline"
                    title="尚無數據"
                    description="請先至「匯入」頁面載入 CSV 檔案"
                />
            </View>
        );
    }

    return (
        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 30 }}>
            {/* Date Range Selector */}
            <PageChrome>
                <DateRangeSelector
                    startDate={startDate}
                    endDate={endDate}
                    onDateChange={handleDateChange}
                    subLabel={`淨存額 $${formatNumber(periodSummary.totalIncome - periodSummary.totalExpense)}`}
                />
            </PageChrome>

            <View style={styles.filterSection}>
                <Text style={styles.controlLabel}>帳戶範圍</Text>
                <SegmentedControl
                    options={[
                        { value: 'all', label: '全部', icon: 'apps-outline' },
                        { value: 'personal', label: '個人', icon: 'person-outline' },
                        { value: 'shared', label: '共享', icon: 'people-outline' },
                    ]}
                    value={accountViewType}
                    onChange={setAccountViewType}
                    colors={colors}
                    variant="filter"
                    accessibilityLabel="帳戶範圍篩選"
                />
            </View>

            {/* Summary Cards Grid */}
            <View style={styles.summaryGrid}>
                <SummaryCard index={0} title="資產" value={periodSummary.totalBalance} previousValue={previousPeriodSummary.totalBalance}
                    onPress={() => setBalanceModalVisible(true)} colors={colors} styles={styles} />
                <SummaryCard index={1} title="收入" value={periodSummary.totalIncome} previousValue={previousPeriodSummary.totalIncome}
                    onPress={() => handleSummaryCardClick('income')} colors={colors} styles={styles} />
                <SummaryCard index={2} title="支出" value={periodSummary.totalExpense} previousValue={previousPeriodSummary.totalExpense}
                    invertColor onPress={() => handleSummaryCardClick('expense')} colors={colors} styles={styles} />
                <SummaryCard index={3} title="現金結餘率" value={currentSavingsRate} previousValue={prevSavingsRate} isPercentage
                    onPress={() => setSavingsModalVisible(true)} colors={colors} styles={styles} />
            </View>

            <ScopeNote
                colors={colors}
                styles={styles}
                splitProjects={budgetConfig.splitProjects}
            />



            {/* Account List and Ratio Visualization Area */}
            {accountTableData.hasAnyAccounts ? (
                <View style={{ marginTop: 20 }}>
                    <View style={styles.accountViewToolbar}>
                        <View style={styles.accountViewCopy}>
                            <Text style={styles.accountViewTitle}>{showRatioView ? '資產分配' : '帳戶明細'}</Text>
                            <Text style={styles.accountViewSubtitle}>{showRatioView ? '依資產類別檢視佔比' : '點擊類別展開帳戶'}</Text>
                        </View>
                        <SegmentedControl
                            options={[
                                { value: 'list', label: '列表', icon: 'list-outline' },
                                { value: 'ratio', label: '比例', icon: 'pie-chart-outline' },
                            ]}
                            value={showRatioView ? 'ratio' : 'list'}
                            onChange={(v) => setShowRatioView(v === 'ratio')}
                            variant="view"
                            accessibilityLabel="帳戶檢視模式"
                        />
                    </View>

                    {showRatioView ? (
                        <AccountRatioPanel
                            groups={accountTableData.groups}
                            colors={colors}
                            assetClassColors={assetClassColors}
                        />
                    ) : (
                        <View style={styles.accountListContainer}>
                            {accountTableData.groups.filter(g => g.accounts.length > 0).map(group => (
                                <AccountGroupCard
                                    key={`list-${group.category}`}
                                    group={group}
                                    accentColor={assetClassColors[group.category]}
                                    expandedSubGroups={expandedSubGroups}
                                    colors={colors}
                                    typography={typography}
                                    styles={styles}
                                    onToggleGroup={toggleGroup}
                                    onToggleSubGroup={toggleSubGroup}
                                    onAccountPress={handleAccountClick}
                                />
                            ))}
                        </View>
                    )}
                </View>
            ) : (
                <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                    <Text style={{ color: colors.textMuted }}>沒有任何紀錄</Text>
                </View>
            )
            }

            {/* Detail Modal (shared component) — 僅開啟時掛載 */}
            {detailModal.visible ? (
                <DetailModal
                    visible
                    title={detailModal.title}
                    subtitle={detailModal.subtitle}
                    records={detailModal.data}
                    onClose={() => setDetailModal({ ...detailModal, visible: false })}
                />
            ) : null}

            {isAccountSettingsVisible ? (
                <AccountSettingsModal
                    visible
                    onClose={() => setIsAccountSettingsVisible(false)}
                    excludedAccounts={excludedAccounts}
                    onSave={saveExcludedAccounts}
                />
            ) : null}

            {accountDetailModal.visible ? (
                <AccountDetailModal
                    visible
                    accountName={accountDetailModal.accountName}
                    onClose={() => setAccountDetailModal({ ...accountDetailModal, visible: false })}
                    onOpenInvestment={openAccountInvestment}
                />
            ) : null}

            {/* Dedicated Balance Modal */}
            {balanceModalVisible ? (
            <Modal visible animationType="none" transparent presentationStyle="overFullScreen">
                <ModalBackdrop colors={colors}>
                    <TouchableWithoutFeedback onPress={() => setBalanceModalVisible(false)}>
                        <View style={{ flex: 1, width: '100%' }} />
                    </TouchableWithoutFeedback>
                    <BottomSheetGestureWrapper
                        swipe={balanceSwipe}
                        style={[styles.modalSheet, { height: '85%' }, withContinuousRadius(RADIUS.xl)]}
                        header={(
                            <>
                                <View style={styles.modalHandleBar} />
                                <SheetHeader title="資產趨勢與未來預估" onClose={() => setBalanceModalVisible(false)} style={{ backgroundColor: 'transparent' }} />
                            </>
                        )}
                    >
                        <GHScrollView
                            contentContainerStyle={styles.modalScrollContent}
                            onScroll={balanceSwipe.handleScroll}
                            scrollEventThrottle={balanceSwipe.scrollEventThrottle}
                        >

                            {/* Future Wealth Projection Card */}
                            {wealthProjection ? (
                                <View style={styles.projectionCard}>
                                    <View style={styles.projectionHeader}>
                                        <Ionicons name="sparkles-outline" size={18} color={colors.primary} style={styles.projectionIcon} />
                                        <Text style={{ ...typography.body, fontWeight: '800', color: colors.primary }}>未來財富預估</Text>
                                    </View>
                                    <Text style={[typography.bodySm, styles.projectionDesc, { color: colors.textSecondary }]}>
                                        起點是目前總餘額，成長用近 12 期<Text style={{ fontWeight: '700' }}>實際淨流</Text>
                                        {' '}
                                        <Text style={{ fontWeight: '700', color: wealthProjection.monthlyCash >= 0 ? colors.green : colors.red }}>${formatInteger(wealthProjection.monthlyCash)}</Text>
                                        ／月 推算（含家庭總額）：
                                    </Text>

                                    <View style={[styles.projectionGrid, SHADOWS.sm]}>
                                        <View style={styles.projectionCol}>
                                            <Text style={styles.projectionLabel}>半年後</Text>
                                            <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${formatInteger(periodSummary.totalBalance + wealthProjection.monthlyCash * 6)}</Text>
                                        </View>
                                        <View style={styles.projectionCol}>
                                            <Text style={styles.projectionLabel}>一年後</Text>
                                            <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${formatInteger(periodSummary.totalBalance + wealthProjection.monthlyCash * 12)}</Text>
                                        </View>
                                        <View style={styles.projectionColLast}>
                                            <Text style={styles.projectionLabel}>五年後</Text>
                                            <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${formatInteger(periodSummary.totalBalance + wealthProjection.monthlyCash * 60)}</Text>
                                        </View>
                                    </View>

                                    <Text style={[typography.bodySm, styles.projectionFoot, { color: colors.textMuted }]}>
                                        個人份額口徑：${formatInteger(wealthProjection.monthlyShare)}／月（共同專案與投資已折半，僅供對照）
                                    </Text>
                                </View>
                            ) : null}

                            {past12PeriodsData.length > 0 && (
                                <View style={styles.chartCard}>
                                    <Text style={[typography.caption, styles.chartCardTitle, { color: colors.textMuted }]}>過去 12 期資產與收支組合走勢</Text>

                                    <View style={styles.modalLegendRow}>
                                        <View style={styles.modalLegendEntry}>
                                            <View style={[styles.legendDotRound, { backgroundColor: colors.primary }]} />
                                            <Text style={styles.modalLegendText}>資產折線</Text>
                                        </View>
                                        <View style={styles.modalLegendEntry}>
                                            <View style={[styles.legendDotSquare, { backgroundColor: colors.green }]} />
                                            <Text style={styles.modalLegendText}>收入</Text>
                                        </View>
                                        <View style={styles.modalLegendEntry}>
                                            <View style={[styles.legendDotSquare, { backgroundColor: colors.red }]} />
                                            <Text style={styles.modalLegendText}>支出</Text>
                                        </View>
                                    </View>

                                    {(() => {
                                        const reversedPeriods = [...past12PeriodsData].reverse();
                                        const comboBarData: any[] = [];
                                        const comboLineData: any[] = [];
                                        reversedPeriods.forEach(d => {
                                            // 1. Income Bar (label under it, but we can center it subtly using spaces or just accept the left alignment)
                                            comboBarData.push({ value: d.income, label: d.shortLabel, spacing: 2, frontColor: colors.green });
                                            // 2. Expense Bar
                                            comboBarData.push({ value: d.expense, frontColor: colors.red });

                                            // Only ONE line data point per period!
                                            comboLineData.push({
                                                value: d.endBalance,
                                                dataPointText: Math.abs(d.endBalance) >= 1000 ? (d.endBalance / 1000).toFixed(0) + 'k' : Math.round(d.endBalance).toString(),
                                                textColor: colors.textPrimary,
                                                textShiftY: -10,
                                                textFontSize: 10,
                                            });
                                        });

                                        const maxColValue = Math.max(...reversedPeriods.flatMap(d => [d.income, d.expense, d.endBalance]));
                                        const chartMaxValue = Math.max(0, maxColValue * 1.15); // Add 15% headroom

                                        return (
                                            <BarChart
                                                data={comboBarData}
                                                showLine
                                                lineData={comboLineData}
                                                lineConfig={{
                                                    color: colors.primary,
                                                    thickness: 3,
                                                    dataPointsColor: colors.primary,
                                                    dataPointsRadius: 4,
                                                    shiftX: 5, // Slightly reduced to center perfectly against the visual weight of the double bars
                                                    spacing: 34, // 12(barWidth) + 34 = 46px (total group step: 12+2+12+20)
                                                }}
                                                maxValue={chartMaxValue}
                                                barWidth={12}
                                                spacing={20}
                                                scrollToEnd
                                                initialSpacing={20}
                                                endSpacing={30}
                                                barBorderRadius={3}
                                                rulesColor={colors.divider}
                                                yAxisThickness={0}
                                                xAxisThickness={0}
                                                width={windowWidth - 60}
                                                height={160}
                                                yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                                xAxisLabelTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                            />
                                        );
                                    })()}
                                </View>
                            )}

                            {past12PeriodsData.map((data, index) => (
                                <View key={index} style={[styles.periodCard, SHADOWS.sm]}>
                                    <View style={styles.periodCardHeader}>
                                        <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>{data.monthLabel}</Text>
                                        <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                                            ${formatInteger(data.endBalance)}
                                        </Text>
                                    </View>

                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>總收入</Text>
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${formatInteger(data.income)}</Text>
                                    </View>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>總支出</Text>
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${formatInteger(data.expense)}</Text>
                                    </View>
                                    <View style={styles.statDivider} />
                                    <View style={[styles.statRow, { marginBottom: 0 }]}>
                                        <Text style={styles.statLabel}>淨變化</Text>
                                        <Text style={{ color: data.net >= 0 ? colors.green : colors.red, fontWeight: '700' }}>
                                            {data.net >= 0 ? '+' : '-'}${formatInteger(Math.abs(data.net))}
                                        </Text>
                                    </View>
                                </View>
                            ))}
                        </GHScrollView>
                    </BottomSheetGestureWrapper>
                </ModalBackdrop>
            </Modal>
            ) : null}

            {/* Dedicated Savings Rate Modal */}
            {savingsModalVisible ? (
            <Modal visible animationType="none" transparent presentationStyle="overFullScreen">
                <ModalBackdrop colors={colors}>
                    <TouchableWithoutFeedback onPress={() => setSavingsModalVisible(false)}>
                        <View style={{ flex: 1, width: '100%' }} />
                    </TouchableWithoutFeedback>
                    <BottomSheetGestureWrapper
                        swipe={savingsSwipe}
                        style={[styles.modalSheet, { height: '80%' }, withContinuousRadius(RADIUS.xl)]}
                        header={(
                            <>
                                <View style={styles.modalHandleBar} />
                                <SheetHeader title="現金結餘率趨勢 (過去 12 期)" onClose={() => setSavingsModalVisible(false)} style={{ backgroundColor: 'transparent' }} />
                            </>
                        )}
                    >
                        <GHScrollView
                            contentContainerStyle={styles.modalScrollContent}
                            onScroll={savingsSwipe.handleScroll}
                            scrollEventThrottle={savingsSwipe.scrollEventThrottle}
                        >
                            {/* Trend Chart (BarChart with dynamic red/green bars based on net amount) */}
                            {past12PeriodsData.length > 0 && (
                                <View style={styles.chartCard}>
                                    <Text style={[typography.caption, styles.chartCardTitle, { color: colors.textMuted }]}>過去 12 期淨存額與現金結餘率</Text>
                                    {(() => {
                                        const maxRate = Math.max(...past12PeriodsData.map(d => d.rate));
                                        const rateMaxValue = Math.max(0, maxRate + (maxRate * 0.15) + 15);
                                        return (
                                            <LineChartBicolor
                                                data={[...past12PeriodsData].reverse().map(d => ({
                                                    value: d.rate,
                                                    label: d.shortLabel,
                                                    dataPointText: Math.abs(d.net) >= 1000 ? (d.net > 0 ? '+' : '') + (d.net / 1000).toFixed(1) + 'k' : (d.net > 0 ? '+' : '') + Math.round(d.net).toString(),
                                                    textColor: d.net >= 0 ? colors.green : colors.red,
                                                    textShiftY: d.net >= 0 ? -12 : 12,
                                                    textFontSize: 10
                                                }))}
                                                maxValue={rateMaxValue}
                                                areaChart
                                                color={colors.green}
                                                colorNegative={colors.red}
                                                startFillColor={colors.green}
                                                endFillColor={colors.green}
                                                startFillColorNegative={colors.red}
                                                endFillColorNegative={colors.red}
                                                startOpacity={0.2}
                                                endOpacity={0.01}
                                                startOpacityNegative={0.2}
                                                endOpacityNegative={0.01}
                                                thickness={3}
                                                hideDataPoints={false}
                                                dataPointsRadius={3}
                                                scrollToEnd
                                                spacing={45}
                                                initialSpacing={20}
                                                endSpacing={50}
                                                rulesColor={colors.divider}
                                                yAxisThickness={0}
                                                xAxisThickness={0}
                                                width={windowWidth - 60}
                                                height={160}
                                                yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                            />
                                        );
                                    })()}
                                </View>
                            )}

                            {/* List items ordered with newest period on top */}
                            {past12PeriodsData.map((data, index) => (
                                <View key={index} style={[styles.periodCard, SHADOWS.sm]}>
                                    <View style={styles.periodCardHeader}>
                                        <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>{data.monthLabel}</Text>
                                        <View style={[styles.rateBadge, { backgroundColor: data.rate >= 0 ? colors.greenLight : colors.redLight }]}>
                                            <Text style={{ color: data.rate >= 0 ? colors.green : colors.red, fontWeight: '800', fontSize: 13 }}>
                                                {data.rate.toFixed(1)}%
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>總收入</Text>
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${formatInteger(data.income)}</Text>
                                    </View>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>總支出</Text>
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${formatInteger(data.expense)}</Text>
                                    </View>
                                    <View style={styles.statDivider} />
                                    <View style={[styles.statRow, { marginBottom: 0 }]}>
                                        <Text style={styles.statLabel}>淨存額</Text>
                                        <Text style={{ color: data.net >= 0 ? colors.green : colors.red, fontWeight: '700' }}>
                                            {data.net >= 0 ? '+' : '-'}${formatInteger(Math.abs(data.net))}
                                        </Text>
                                    </View>
                                </View>
                            ))}
                        </GHScrollView>
                    </BottomSheetGestureWrapper>
                </ModalBackdrop>
            </Modal>
            ) : null}
        </ScrollView>
    );
}
