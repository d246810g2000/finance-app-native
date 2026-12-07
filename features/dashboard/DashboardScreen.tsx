
import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { useIdleReady } from '../../hooks/useIdleReady';
import { useDateRange } from '../../hooks/useDateRange';
import { useDetailModal } from '../../hooks/useDetailModal';
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS, ASSET_CLASSES } from '../../config/constants';
import { useAppTheme } from '../../context/ThemeContext';
import { endOfMonth, startOfMonth } from '../../utils/dateUtils';
import { formatNumber } from '../../utils/format';
import { RangePageHeader } from '../../components/layout/PageDateHeader';
import BalanceTrendSheet from './components/BalanceTrendSheet';
import SavingsRateSheet from './components/SavingsRateSheet';
import GoalsCard from './components/GoalsCard';
import GoalsManageSheet from './components/GoalsManageSheet';
import HeaderActionButton from '../../components/layout/HeaderActionButton';
import { DetailModalHost } from '../detail';
import { AccountSettingsModal } from '../account';
import { accountDetailPath } from '../account/accountRoutes';
import SegmentedControl from '../../components/ui/SegmentedControl';
import EmptyState from '../../components/ui/EmptyState';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useIsFocused } from 'expo-router/react-navigation';
import { buildHistoricalPeriods } from './assetViewModel';
import { buildAccountTableData, buildDashboardAggregation, buildKpiRecords } from './dashboardViewModel';
import { useBottomSheetSwipe } from '../../hooks/useBottomSheetSwipe';
import { useRouter } from 'expo-router';
import { useFinanceUI } from '../../context/FinanceUIContext';
import { SummaryCard } from './components/SummaryCard';
import { ScopeNote } from './components/ScopeNote';
import { AccountRatioPanel } from './components/AccountRatioPanel';
import { AccountGroupCard } from './components/AccountTree';
import { createDashboardStyles } from './components/dashboardStyles';
import AccountScopeSegmented, { type AccountScope } from '../../components/ui/AccountScopeSegmented';
import { listGoalProgress } from '../../services/goals/goalsService';
import {
    buildCashflowForecast,
    deriveVariableExpenseAverage,
} from '../../services/goals/cashflowForecast';
import { averageClosedMonthIncomeExpense } from '../../services/goals/closedMonthAverages';
import { filterRecordsForForecast } from '../../services/goals/forecastScope';
import { computeNetWorthAsOf } from '../../services/ledger/netWorthService';
import { detectRecurringCharges } from '../../services/health/financialHealthService';
import {
    applyRecurringPrefs,
    summarizeRecurringManage,
} from '../../services/health/recurringManage';

// SegmentedControl 以 memo 包裝，選項陣列必須保持穩定參考才會跳過重繪。
type SegmentOption<T extends string> = {
    value: T;
    label: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
};

const ACCOUNT_VIEW_OPTIONS: SegmentOption<'list' | 'ratio'>[] = [
    { value: 'list', label: '列表', icon: 'list-outline' },
    { value: 'ratio', label: '比例', icon: 'pie-chart-outline' },
];

export default function DashboardScreen() {
    const { records, recordIndex, ledgerEpoch } = useFinanceRecords();
    const {
        budgetConfig,
        excludedAccounts,
        saveExcludedAccounts,
        financialGoals,
        upsertFinancialGoal,
        removeFinancialGoal,
        recurringPrefs,
    } = useFinanceSettings();
    const { colors, typography, assetClassColors } = useAppTheme();
    const isFocused = useIsFocused();
    const { pageAction, clearPageAction } = useFinanceUI();
    const styles = useMemo(() => createDashboardStyles(colors), [colors]);
    const navigation = useNavigation();
    const router = useRouter();
    const [accountViewType, setAccountViewType] = useState<AccountScope>('personal');
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set(Object.keys(ASSET_CLASSES)));
    const [expandedSubGroups, setExpandedSubGroups] = useState<Record<string, boolean>>({});
    const [showRatioView, setShowRatioView] = useState(false);
    const ratioReady = useIdleReady(showRatioView);

    const [isAccountSettingsVisible, setIsAccountSettingsVisible] = useState(false);

    React.useLayoutEffect(() => {
        navigation.setOptions({
            headerRight: () => (
                <HeaderActionButton
                    icon="settings-outline"
                    onPress={() => setIsAccountSettingsVisible(true)}
                    accessibilityLabel="帳戶顯示設定"
                />
            ),
        });
    }, [navigation]);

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

    const { startDate, endDate, handleDateChange } = useDateRange(startOfMonth, endOfMonth);

    const { detailModal, openDetailModal, closeDetailModal } = useDetailModal();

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
            recordIndex,
        }),
        [ledgerEpoch, recordIndex, startDate, endDate, accountFilter, excludedAccounts, budgetConfig.splitProjects],
    );

    const currentSavingsRate = periodSummary.totalIncome > 0
        ? ((periodSummary.totalIncome - periodSummary.totalExpense) / periodSummary.totalIncome) * 100 : 0;
    const prevSavingsRate = previousPeriodSummary.totalIncome > 0
        ? ((previousPeriodSummary.totalIncome - previousPeriodSummary.totalExpense) / previousPeriodSummary.totalIncome) * 100 : 0;

    const handleSummaryCardClick = useCallback((type: 'income' | 'expense') => {
        const transformed = buildKpiRecords({
            records,
            startDate,
            endDate,
            accountFilter,
            excludedAccounts,
            splitProjects: budgetConfig.splitProjects,
            kind: type,
            recordIndex,
        });
        const splitNote = budgetConfig.splitProjects && budgetConfig.splitProjects.length > 0
            ? '；共同專案以 50% 顯示'
            : '';
        openDetailModal(
            `${type === 'income' ? '收入' : '支出'}明細`,
            transformed,
            type === 'income'
                ? `已排除代付回款、期初與轉帳${splitNote}`
                : `已排除代付與轉帳${splitNote}`,
        );
    }, [records, recordIndex, startDate, endDate, accountFilter, excludedAccounts, budgetConfig.splitProjects, openDetailModal]);

    const handleAccountClick = useCallback((accountName: string) => {
        router.push(accountDetailPath(accountName) as never);
    }, [router]);

    const [savingsModalVisible, setSavingsModalVisible] = useState(false);
    const [balanceModalVisible, setBalanceModalVisible] = useState(false);
    const [goalsSheetVisible, setGoalsSheetVisible] = useState(false);
    const balanceSwipe = useBottomSheetSwipe(() => setBalanceModalVisible(false), balanceModalVisible);
    const savingsSwipe = useBottomSheetSwipe(() => setSavingsModalVisible(false), savingsModalVisible);

    const goalProgress = useMemo(
        () => listGoalProgress(financialGoals),
        [financialGoals],
    );

    // SummaryCard / SegmentedControl 都是 memo 元件，回呼需保持穩定。
    const openBalanceModal = useCallback(() => setBalanceModalVisible(true), []);
    const openSavingsModal = useCallback(() => setSavingsModalVisible(true), []);
    const openIncomeDetail = useCallback(() => handleSummaryCardClick('income'), [handleSummaryCardClick]);
    const openExpenseDetail = useCallback(() => handleSummaryCardClick('expense'), [handleSummaryCardClick]);
    const handleAccountViewChange = useCallback((value: 'list' | 'ratio') => {
        setShowRatioView(value === 'ratio');
    }, []);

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

    // 圖表資料只在 12 期資料或主題色變動時重建；否則每次開啟其他彈窗都會讓 gifted-charts 重新量測、重播動畫。
    const savingsComboChart = useMemo(() => {
        if (past12PeriodsData.length === 0) return null;
        const reversedPeriods = [...past12PeriodsData].reverse();
        const comboBarData: any[] = [];
        const comboLineData: any[] = [];
        reversedPeriods.forEach(d => {
            comboBarData.push({ value: d.income, label: d.shortLabel, spacing: 2, frontColor: colors.green });
            comboBarData.push({ value: d.expense, frontColor: colors.red });
            comboLineData.push({
                value: d.endBalance,
                dataPointText: Math.abs(d.endBalance) >= 1000 ? (d.endBalance / 1000).toFixed(0) + 'k' : Math.round(d.endBalance).toString(),
                textColor: colors.textPrimary,
                textShiftY: -10,
                textFontSize: 10,
            });
        });
        const maxColValue = Math.max(...reversedPeriods.flatMap(d => [d.income, d.expense, d.endBalance]));
        return { comboBarData, comboLineData, chartMaxValue: Math.max(0, maxColValue * 1.15) };
    }, [past12PeriodsData, colors]);

    const savingsRateChart = useMemo(() => {
        if (past12PeriodsData.length === 0) return null;
        const points = [...past12PeriodsData].reverse().map(d => ({
            value: d.rate,
            label: d.shortLabel,
            dataPointText: Math.abs(d.net) >= 1000 ? (d.net > 0 ? '+' : '') + (d.net / 1000).toFixed(1) + 'k' : (d.net > 0 ? '+' : '') + Math.round(d.net).toString(),
            textColor: d.net >= 0 ? colors.green : colors.red,
            textShiftY: d.net >= 0 ? -12 : 12,
            textFontSize: 10,
        }));
        const maxRate = Math.max(...past12PeriodsData.map(d => d.rate));
        return { points, maxValue: Math.max(0, maxRate + (maxRate * 0.15) + 15) };
    }, [past12PeriodsData, colors]);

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

    const cashflowForecast = useMemo(() => {
        if (!balanceModalVisible) return null;
        const asOf = new Date();
        const forecastScope = { accountFilter, excludedAccounts };
        const closed = averageClosedMonthIncomeExpense({
            records,
            recordIndex,
            asOf,
            months: 6,
            ...forecastScope,
        });
        // 固定支出與月均／淨資產同一實際帳戶範圍（不套 Health 專案受益）
        const forecastRecords = filterRecordsForForecast(records, forecastScope);
        const managed = applyRecurringPrefs(
            detectRecurringCharges(forecastRecords, { excludedAccounts }),
            recurringPrefs,
        );
        const fixed = summarizeRecurringManage(managed).monthlyConfirmed;
        const startingBalance = computeNetWorthAsOf(records, asOf, {
            accountFilter,
            excludedAccounts,
            recordIndex,
        }).netWorth;
        const rangeLabel = closed.monthKeys.length
            ? `${closed.monthKeys[closed.monthKeys.length - 1]}～${closed.monthKeys[0]}`
            : undefined;
        const scopeLabel =
            accountViewType === 'personal' ? '個人' : accountViewType === 'shared' ? '共享' : '全部';
        return buildCashflowForecast({
            startingBalance,
            asOf,
            months: 6,
            avgMonthlyIncome: closed.avgIncome,
            avgMonthlyVariableExpense: deriveVariableExpenseAverage(closed.avgExpense, fixed),
            confirmedFixedMonthly: fixed,
            sampleMonths: closed.sampleMonths,
            sampleRangeLabel: rangeLabel,
            scopeLabel,
        });
    }, [
        balanceModalVisible,
        records,
        recordIndex,
        accountFilter,
        accountViewType,
        excludedAccounts,
        recurringPrefs,
    ]);

    const accountTableData = useMemo(
        () => buildAccountTableData(aggregatedSummary, collapsedGroups),
        [aggregatedSummary, collapsedGroups],
    );

    const visibleAccountGroups = useMemo(
        () => accountTableData.groups.filter((group) => group.accounts.length > 0),
        [accountTableData.groups],
    );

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
            <RangePageHeader
                startDate={startDate}
                endDate={endDate}
                onDateChange={handleDateChange}
                subLabel={`淨存額 $${formatNumber(periodSummary.totalIncome - periodSummary.totalExpense)}`}
            />

            <View style={styles.filterSection}>
                <Text style={styles.controlLabel}>帳戶範圍</Text>
                <AccountScopeSegmented
                    value={accountViewType}
                    onChange={setAccountViewType}
                    colors={colors}
                />
            </View>

            {/* Summary Cards Grid */}
            <View style={styles.summaryGrid}>
                <SummaryCard index={0} title="資產" value={periodSummary.totalBalance} previousValue={previousPeriodSummary.totalBalance}
                    onPress={openBalanceModal} colors={colors} styles={styles} />
                <SummaryCard index={1} title="收入" value={periodSummary.totalIncome} previousValue={previousPeriodSummary.totalIncome}
                    onPress={openIncomeDetail} colors={colors} styles={styles} />
                <SummaryCard index={2} title="支出" value={periodSummary.totalExpense} previousValue={previousPeriodSummary.totalExpense}
                    invertColor onPress={openExpenseDetail} colors={colors} styles={styles} />
                <SummaryCard index={3} title="現金結餘率" value={currentSavingsRate} previousValue={prevSavingsRate} isPercentage
                    onPress={openSavingsModal} colors={colors} styles={styles} />
            </View>

            <ScopeNote
                colors={colors}
                styles={styles}
                splitProjects={budgetConfig.splitProjects}
            />

            <GoalsCard
                progressList={goalProgress}
                onPress={() => setGoalsSheetVisible(true)}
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
                            options={ACCOUNT_VIEW_OPTIONS}
                            value={showRatioView ? 'ratio' : 'list'}
                            onChange={handleAccountViewChange}
                            variant="view"
                            accessibilityLabel="帳戶檢視模式"
                        />
                    </View>

                    {showRatioView ? (
                        ratioReady ? (
                        <AccountRatioPanel
                            groups={accountTableData.groups}
                            colors={colors}
                            assetClassColors={assetClassColors}
                        />
                        ) : (
                            <View style={{ paddingVertical: 32, alignItems: 'center' }}>
                                <Text style={{ color: colors.textMuted }}>載入比例圖…</Text>
                            </View>
                        )
                    ) : (
                        <View style={styles.accountListContainer}>
                            {visibleAccountGroups.map(group => (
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
            <DetailModalHost modal={detailModal} onClose={closeDetailModal} />

            {isAccountSettingsVisible ? (
                <AccountSettingsModal
                    visible
                    onClose={() => setIsAccountSettingsVisible(false)}
                    excludedAccounts={excludedAccounts}
                    onSave={saveExcludedAccounts}
                />
            ) : null}

            {/* Dedicated Balance Modal */}
            {balanceModalVisible ? (
                <BalanceTrendSheet
                    onClose={() => setBalanceModalVisible(false)}
                    swipe={balanceSwipe}
                    styles={styles}
                    totalBalance={periodSummary.totalBalance}
                    wealthProjection={wealthProjection}
                    cashflowForecast={cashflowForecast}
                    periods={past12PeriodsData}
                    comboChart={savingsComboChart}
                />
            ) : null}

            {/* Dedicated Savings Rate Modal */}
            {savingsModalVisible ? (
                <SavingsRateSheet
                    onClose={() => setSavingsModalVisible(false)}
                    swipe={savingsSwipe}
                    styles={styles}
                    periods={past12PeriodsData}
                    rateChart={savingsRateChart}
                />
            ) : null}

            {goalsSheetVisible ? (
                <GoalsManageSheet
                    visible
                    progressList={goalProgress}
                    onClose={() => setGoalsSheetVisible(false)}
                    onUpsert={(goal) => { void upsertFinancialGoal(goal); }}
                    onRemove={(goalId) => { void removeFinancialGoal(goalId); }}
                />
            ) : null}
        </ScrollView>
    );
}
