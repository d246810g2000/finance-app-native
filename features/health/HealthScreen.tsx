import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useAppTheme } from '../../context/ThemeContext';
import { formatMoney } from '../../utils/format';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { useIdleReady } from '../../hooks/useIdleReady';
import { useMonthNavigator } from '../../hooks/useMonthNavigator';
import { AppColors } from '../../theme';
import {
    type HealthInsight,
    type RecurringCharge,
} from '../../services/health/financialHealthService';
import { buildHealthScreenData } from './healthViewModel';
import {
    buildAdvanceDrilldown,
    buildCashFlowSplitDrilldown,
    buildCategoryDrilldown,
    buildDuplicateCandidateDrilldown,
    buildInsightDrilldown,
    buildKpiDrilldown,
    buildRecurringDrilldown,
    buildScoreDrilldown,
    buildUntaggedDrilldown,
    buildUntaggedGroupDrilldown,
    type HealthDrilldownResult,
} from './healthDrilldown';
import { groupUntaggedRecords } from '../../services/health/dataQualityService';
import {
    buildDataQualityCenter,
    type DataQualityCenterItem,
} from '../../services/health/dataQualityCenter';
import UntaggedReviewSheet from './components/UntaggedReviewSheet';
import PickListSheet from './components/PickListSheet';
import DataQualityManageSheet from './components/DataQualityManageSheet';
import { transformRecordsForExport } from '../../services/records/recordTransform';
import { buildInvestmentValuation } from '../../services/investment/investmentValuationService';
import { loadStockInfoCache, type StockInfoCache } from '../../services/investment/stockInfoService';
import { loadStockPriceCache, type StockPriceCache } from '../../services/investment/stockPriceService';
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS } from '../../config/constants';
import { MonthPageHeader } from '../../components/layout/PageDateHeader';
import MonthPickerModal from '../../components/layout/MonthPickerModal';
import AccountScopeSegmented, { type AccountScope } from '../../components/ui/AccountScopeSegmented';
import EmptyState from '../../components/ui/EmptyState';
import CashflowSankeyChart from './components/CashflowSankeyChart';
import { DetailModal } from '../detail';
import HealthKpiCard from './components/HealthKpiCard';
import HealthGlanceGrid from './components/HealthGlanceGrid';
import InsightsSection from './components/InsightsSection';
import { monthProgress } from '../../services/health/monthProgress';
import RecurringChargesCard from './components/RecurringChargesCard';
import RecurringManageSheet from './components/RecurringManageSheet';
import MetricDetailSheet from './components/MetricDetailSheet';
import AdvanceNetWorthRow from './components/AdvanceNetWorthRow';
import DataQualitySection from './components/DataQualitySection';
import ExpenseMix from './components/ExpenseMix';
import CashflowYearChart from './components/CashflowYearChart';
import { INSIGHT_BADGE, monthShort } from './components/healthFormat';
import {
    applyRecurringPrefs,
    filterActiveRecurring,
    summarizeRecurringManage,
    type ManagedRecurringCharge,
} from '../../services/health/recurringManage';
import { getUpcomingPayments } from '../../services/health/recurringCharges';
import {
    buildMetricExplanation,
    kpiKindToExplainKind,
    scoreKeyToExplainKind,
    type MetricExplainKind,
    type MetricExplanation,
} from '../../services/health/metricExplain';

export default function HealthScreen() {
    const { width } = useWindowDimensions();
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { records } = useFinanceRecords();
    const {
        budgets,
        budgetConfig,
        excludedAccounts,
        customMappings,
        recurringPrefs,
        setRecurringChargeStatus,
        dataQualityPrefs,
        setDataQualityItemStatus,
    } = useFinanceSettings();
    const isFocused = useIsFocused();
    const {
        targetMonth,
        monthLabel,
        showMonthPicker,
        goPrev,
        goNext,
        openMonthPicker,
        closeMonthPicker,
        selectMonth,
    } = useMonthNavigator();
    const [ownership, setOwnership] = useState<AccountScope>('all');
    const [drilldown, setDrilldown] = useState<HealthDrilldownResult | null>(null);
    const [metricSheet, setMetricSheet] = useState<{
        explanation: MetricExplanation;
        drilldown: HealthDrilldownResult | null;
    } | null>(null);

    const screenData = useFocusedMemo(
        isFocused,
        () => buildHealthScreenData({
            ownership,
            excludedAccounts,
            records,
            targetMonth,
            budgetConfig,
            budgets,
            isFocused: true,
            previousDashboard: null,
            customMappings,
        }),
        [
            ownership,
            excludedAccounts,
            records,
            targetMonth,
            budgetConfig,
            budgets,
            customMappings,
        ],
    );
    const dashboard = screenData.dashboard;
    const scopedRows = screenData.scopedRows;
    const accountScopedRows = screenData.accountScopedRows;
    const advance = screenData.advance;
    const netWorth = screenData.netWorth;

    const dataQualityCenter = useFocusedMemo(
        isFocused,
        () => buildDataQualityCenter(records, {
            excludedAccounts,
            prefs: dataQualityPrefs,
        }),
        [records, excludedAccounts, dataQualityPrefs],
    );
    const dataQuality = dataQualityCenter.base;

    const [priceCache, setPriceCache] = useState<StockPriceCache | null>(null);
    const [infoCache, setInfoCache] = useState<StockInfoCache | null>(null);
    useEffect(() => {
        let mounted = true;
        Promise.all([loadStockPriceCache(), loadStockInfoCache()])
            .then(([prices, info]) => {
                if (!mounted) return;
                setPriceCache(prices);
                setInfoCache(info);
            })
            .catch(() => {});
        return () => {
            mounted = false;
        };
    }, []);

    const valuation = useFocusedMemo(
        isFocused,
        () => buildInvestmentValuation(records, priceCache, {
            accounts: ownership === 'personal'
                ? PERSONAL_ACCOUNTS
                : ownership === 'shared'
                    ? SHARED_ACCOUNTS
                    : null,
            infoByName: infoCache?.byName,
        }),
        [records, priceCache, infoCache, ownership],
    );

    const [untaggedVisible, setUntaggedVisible] = useState(false);
    const [pickSheet, setPickSheet] = useState<'reminders' | null>(null);
    const [recurringManageVisible, setRecurringManageVisible] = useState(false);
    const [dataQualityManageVisible, setDataQualityManageVisible] = useState(false);

    const managedRecurring = useMemo(
        () => applyRecurringPrefs(dashboard.recurring, recurringPrefs, scopedRows),
        [dashboard.recurring, recurringPrefs, scopedRows],
    );
    const activeRecurring = useMemo(
        () => filterActiveRecurring(managedRecurring),
        [managedRecurring],
    );
    const recurringSummary = useMemo(
        () => summarizeRecurringManage(managedRecurring),
        [managedRecurring],
    );
    const managedUpcoming = useMemo(
        () => getUpcomingPayments(activeRecurring, new Date()),
        [activeRecurring],
    );
    const untaggedGroups = useMemo(
        () => (untaggedVisible ? groupUntaggedRecords(records, { excludedAccounts }) : []),
        [untaggedVisible, records, excludedAccounts],
    );

    const chartWidth = Math.max(240, width - 32 - 20);
    const scopeLabel = ownership === 'personal'
        ? '個人'
        : ownership === 'shared'
            ? '共享'
            : '全部';
    const scopeHint = ownership === 'personal'
        ? '只計個人帳戶，不含沒標專案、旅遊，以及住家、裝潢等共享專案。分帳與投資股票以 50% 計入。'
        : ownership === 'shared'
            ? '共享帳戶，加上住家支出、裝潢家具等共享專案。分帳與投資股票以 50% 計入。'
            : null;

    const openDrilldown = useCallback((next: HealthDrilldownResult) => {
        setDrilldown({
            ...next,
            title: `${scopeLabel} ${next.title}`,
        });
    }, [scopeLabel]);
    const closeDrilldown = useCallback(() => setDrilldown(null), []);
    const closeMetricSheet = useCallback(() => setMetricSheet(null), []);

    const withScopeTitle = useCallback((next: HealthDrilldownResult): HealthDrilldownResult => ({
        ...next,
        title: `${scopeLabel} ${next.title}`,
    }), [scopeLabel]);

    const openMetricSheet = useCallback((
        kind: MetricExplainKind,
        nextDrilldown: HealthDrilldownResult | null,
    ) => {
        const scoped = nextDrilldown ? withScopeTitle(nextDrilldown) : null;
        const explanation = buildMetricExplanation(kind, {
            targetMonth,
            scopeLabel,
            breakdown: dashboard.health.breakdown,
            score: dashboard.health.score,
            kpi: dashboard.health.kpi,
            cashFlowSplit: dashboard.cashFlowSplit,
            savingsAverageRate: dashboard.savings.averageRate,
            avgDailyExpense: dashboard.behavior.avgDaily,
            txnCount: dashboard.behavior.txnCount,
            sourceCounts: { [kind]: scoped?.records.length ?? 0 },
        });
        setMetricSheet({ explanation, drilldown: scoped });
    }, [
        dashboard.behavior.avgDaily,
        dashboard.behavior.txnCount,
        dashboard.cashFlowSplit,
        dashboard.health.breakdown,
        dashboard.health.kpi,
        dashboard.health.score,
        dashboard.savings.averageRate,
        scopeLabel,
        targetMonth,
        withScopeTitle,
    ]);

    const openMetricRecords = useCallback(() => {
        if (!metricSheet?.drilldown) return;
        const next = metricSheet.drilldown;
        setMetricSheet(null);
        setDrilldown(next);
    }, [metricSheet]);

    useEffect(() => {
        setDrilldown(null);
        setMetricSheet(null);
        setPickSheet(null);
        setRecurringManageVisible(false);
        setDataQualityManageVisible(false);
    }, [ownership, targetMonth]);

    const openScoreDrilldown = useCallback((scoreKey: keyof typeof dashboard.health.breakdown) => {
        const rows = scoreKey === 'housingBurden' ? accountScopedRows : scopedRows;
        openMetricSheet(
            scoreKeyToExplainKind(scoreKey),
            buildScoreDrilldown({
                scoreKey,
                score: dashboard.health.breakdown[scoreKey],
                rows,
                targetMonth,
                budgetConfig,
                budgets,
            }),
        );
    }, [accountScopedRows, budgetConfig, budgets, dashboard.health.breakdown, openMetricSheet, scopedRows, targetMonth]);

    const openScoreTotalExplain = useCallback(() => {
        openMetricSheet('scoreTotal', null);
    }, [openMetricSheet]);

    const openInsightDrilldown = useCallback((insight: HealthInsight) => {
        const rows = insight.id === 'high-housing-burden' ? accountScopedRows : scopedRows;
        openDrilldown(buildInsightDrilldown({
            insight,
            rows,
            targetMonth,
            budgetConfig,
        }));
    }, [accountScopedRows, budgetConfig, openDrilldown, scopedRows, targetMonth]);

    const openKpiDrilldown = useCallback((kind: 'income' | 'expense' | 'net') => {
        openMetricSheet(
            kpiKindToExplainKind(kind),
            buildKpiDrilldown({ kind, rows: scopedRows, targetMonth }),
        );
    }, [openMetricSheet, scopedRows, targetMonth]);

    const openCategoryDrilldown = useCallback((category: string) => {
        openDrilldown(buildCategoryDrilldown({ category, rows: scopedRows, targetMonth }));
    }, [openDrilldown, scopedRows, targetMonth]);

    const openSplitDrilldown = useCallback((
        kind: 'livingIncome' | 'livingExpense' | 'investmentIncome' | 'investmentExpense',
    ) => {
        openDrilldown(buildCashFlowSplitDrilldown({ kind, rows: scopedRows, targetMonth }));
    }, [openDrilldown, scopedRows, targetMonth]);

    const openLivingNetExplain = useCallback(() => {
        openMetricSheet(
            'livingNet',
            buildCashFlowSplitDrilldown({ kind: 'livingExpense', rows: scopedRows, targetMonth }),
        );
    }, [openMetricSheet, scopedRows, targetMonth]);

    const openInvestmentNetExplain = useCallback(() => {
        openMetricSheet(
            'investmentNet',
            buildCashFlowSplitDrilldown({ kind: 'investmentExpense', rows: scopedRows, targetMonth }),
        );
    }, [openMetricSheet, scopedRows, targetMonth]);

    const openSavingsRateExplain = useCallback(() => {
        openMetricSheet('savingsRate', null);
    }, [openMetricSheet]);

    const openAvgDailyExplain = useCallback(() => {
        openMetricSheet(
            'avgDaily',
            buildKpiDrilldown({ kind: 'expense', rows: scopedRows, targetMonth }),
        );
    }, [openMetricSheet, scopedRows, targetMonth]);

    const openAdvanceDrilldown = useCallback(() => {
        openDrilldown(buildAdvanceDrilldown({ summary: advance }));
    }, [advance, openDrilldown]);

    const openRecurringDrilldown = useCallback((charge: RecurringCharge) => {
        openDrilldown(buildRecurringDrilldown({ charge, rows: scopedRows }));
    }, [openDrilldown, scopedRows]);

    const openReminders = useCallback(() => {
        const insights = dashboard.insights;
        const upcoming = managedUpcoming;
        if (insights.length === 1 && upcoming.length === 0) {
            openInsightDrilldown(insights[0]);
            return;
        }
        if (insights.length === 0 && upcoming.length === 1) {
            const charge = activeRecurring.find((item) => item.id === upcoming[0].chargeId);
            if (charge) {
                openRecurringDrilldown(charge);
                return;
            }
        }
        setPickSheet('reminders');
    }, [dashboard.insights, managedUpcoming, activeRecurring, openInsightDrilldown, openRecurringDrilldown]);

    const onPickSelect = useCallback((id: string) => {
        setPickSheet(null);
        if (id.startsWith('insight:')) {
            const insight = dashboard.insights.find((item) => item.id === id.slice('insight:'.length));
            if (insight) openInsightDrilldown(insight);
            return;
        }
        if (id.startsWith('upcoming:')) {
            const charge = activeRecurring.find((item) => item.id === id.slice('upcoming:'.length));
            if (charge) openRecurringDrilldown(charge);
        }
    }, [dashboard.insights, activeRecurring, openInsightDrilldown, openRecurringDrilldown]);

    const openRecurringManage = useCallback(() => setRecurringManageVisible(true), []);
    const closeRecurringManage = useCallback(() => setRecurringManageVisible(false), []);
    const onManagedRecurringView = useCallback((charge: ManagedRecurringCharge) => {
        setRecurringManageVisible(false);
        openRecurringDrilldown(charge);
    }, [openRecurringDrilldown]);

    const openDuplicateDrilldown = useCallback(() => {
        setDrilldown(buildDuplicateCandidateDrilldown({ report: dataQuality }));
    }, [dataQuality]);

    const openUntaggedDrilldown = useCallback(() => {
        setDrilldown(buildUntaggedDrilldown({
            report: dataQuality,
            records,
            excludedAccounts,
        }));
    }, [dataQuality, excludedAccounts, records]);

    const openUntaggedSheet = useCallback(() => setUntaggedVisible(true), []);
    const openDataQualityCenter = useCallback(() => setDataQualityManageVisible(true), []);
    const closeDataQualityCenter = useCallback(() => setDataQualityManageVisible(false), []);
    const openDataQualityItem = useCallback((item: DataQualityCenterItem) => {
        setDataQualityManageVisible(false);
        if (item.kind === 'duplicate_group') {
            openDuplicateDrilldown();
            return;
        }
        if (item.kind === 'untagged_bucket') {
            openUntaggedSheet();
            return;
        }
        if (item.records.length) {
            setDrilldown({
                title: item.title,
                subtitle: `${item.detail} · ${item.records.length} 筆`,
                records: transformRecordsForExport(item.records),
            });
        }
    }, [openDuplicateDrilldown, openUntaggedSheet]);

    const scoreColor = useCallback((score: number | null) => {
        if (score === null) return colors.textMuted;
        if (score >= 75) return colors.green;
        if (score >= 50) return colors.yellow;
        return colors.red;
    }, [colors]);

    const chartsReady = useIdleReady(isFocused && !dashboard.health.insufficientData);
    const canOpenReminders = dashboard.insights.length + managedUpcoming.length > 0;
    const recurringStats = useMemo(() => {
        let periodic = 0;
        let inferred = 0;
        for (const item of activeRecurring) {
            if (item.source === 'periodic') periodic += 1;
            else if (item.source === 'inferred') inferred += 1;
        }
        return { periodic, inferred };
    }, [activeRecurring]);
    const reminderHint = dashboard.insights.length > 0 && managedUpcoming.length > 0
        ? `即將 ${managedUpcoming.length}`
        : undefined;
    const reminderValue = dashboard.insights.length > 0
        ? `${dashboard.insights.length} 則`
        : managedUpcoming.length > 0
            ? `${managedUpcoming.length} 筆即將`
            : '沒有';
    const insightsOpenLabel = useMemo(() => {
        const progress = monthProgress(targetMonth, new Date());
        if (progress.state !== 'open') return null;
        const first = dashboard.insights[0]?.comparisonLabel;
        return first || `截至 ${targetMonth.getMonth() + 1}/${progress.elapsed}`;
    }, [dashboard.insights, targetMonth]);

    const reminderSections = useMemo(() => [
        {
            key: 'insights',
            label: dashboard.insights.length ? '本月值得注意' : undefined,
            items: dashboard.insights.map((insight) => ({
                id: `insight:${insight.id}`,
                title: insight.title,
                subtitle: insight.detail,
                badge: INSIGHT_BADGE[insight.severity],
            })),
        },
        {
            key: 'upcoming',
            label: managedUpcoming.length ? '即將扣款（45 天內）' : undefined,
            items: managedUpcoming.map((payment) => ({
                id: `upcoming:${payment.chargeId}`,
                title: payment.merchant,
                subtitle: `${payment.date} · ${payment.source === 'periodic' ? '週期' : '偵測'}`,
                trailing: formatMoney(payment.amount),
                trailingColor: colors.red,
            })),
        },
    ], [dashboard.insights, managedUpcoming, colors.red]);

    const cashflowYearPoints = useMemo(
        () => dashboard.cashflowYear.map((item) => ({
            value: item.remainder,
            label: monthShort(item.monthKey),
        })),
        [dashboard.cashflowYear],
    );

    return (
        <View style={styles.root}>
            <MonthPageHeader
                dateLabel={monthLabel}
                subLabel={scopeLabel}
                onPrev={goPrev}
                onNext={goNext}
                onCenterPress={openMonthPicker}
            />
            <MonthPickerModal
                visible={showMonthPicker}
                selected={targetMonth}
                onClose={closeMonthPicker}
                onSelect={selectMonth}
            />

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.filterSection}>
                    <Text style={styles.controlLabel}>帳戶範圍</Text>
                    <View style={styles.filterControl}>
                        <AccountScopeSegmented
                            value={ownership}
                            onChange={setOwnership}
                        />
                    </View>
                </View>
                {scopeHint ? <Text style={styles.inlineHelper}>{scopeHint}</Text> : null}

                {dashboard.health.insufficientData ? (
                    <EmptyState
                        icon="heart-outline"
                        title="這個範圍尚無收支資料"
                        description="換一個月份，或切換帳戶範圍再看"
                    />
                ) : (
                    <>
                        <HealthKpiCard
                            health={dashboard.health}
                            scoreColor={scoreColor}
                            onKpiPress={openKpiDrilldown}
                            onScorePress={openScoreDrilldown}
                            onScoreTotalPress={openScoreTotalExplain}
                        />

                        <InsightsSection
                            insights={dashboard.insights}
                            openMonthLabel={insightsOpenLabel}
                            onPressInsight={openInsightDrilldown}
                        />

                        <CashflowSankeyChart data={dashboard.cashflowSankey} height={200} />

                        <HealthGlanceGrid
                            cashFlowSplit={dashboard.cashFlowSplit}
                            savings={dashboard.savings}
                            behavior={dashboard.behavior}
                            structure={dashboard.structure}
                            insightsCount={dashboard.insights.length}
                            upcomingCount={managedUpcoming.length}
                            reminderValue={reminderValue}
                            reminderHint={reminderHint}
                            canOpenReminders={canOpenReminders}
                            onSplitPress={openSplitDrilldown}
                            onLivingNetPress={openLivingNetExplain}
                            onInvestmentNetPress={openInvestmentNetExplain}
                            onSavingsRatePress={openSavingsRateExplain}
                            onAvgDailyPress={openAvgDailyExplain}
                            onCategoryPress={openCategoryDrilldown}
                            onRemindersPress={openReminders}
                        />

                        <RecurringChargesCard
                            recurring={activeRecurring}
                            periodicCount={recurringStats.periodic}
                            inferredCount={recurringStats.inferred}
                            monthlyEstimate={recurringSummary.monthlyConfirmed}
                            pendingCount={recurringSummary.pendingCount}
                            onChargePress={openRecurringDrilldown}
                            onExpandAll={openRecurringManage}
                        />

                        <AdvanceNetWorthRow
                            advance={advance}
                            netWorth={netWorth}
                            valuation={valuation}
                            onAdvancePress={openAdvanceDrilldown}
                        />

                        <DataQualitySection
                            report={dataQualityCenter}
                            onDuplicatePress={openDuplicateDrilldown}
                            onUntaggedPress={openUntaggedSheet}
                            onOpenCenter={openDataQualityCenter}
                        />

                        <ExpenseMix
                            items={dashboard.structure}
                            onOpenCategory={openCategoryDrilldown}
                        />

                        <CashflowYearChart
                            points={cashflowYearPoints}
                            chartWidth={chartWidth}
                            chartsReady={chartsReady}
                        />
                    </>
                )}
            </ScrollView>

            <MetricDetailSheet
                visible={metricSheet != null}
                explanation={metricSheet?.explanation ?? null}
                onClose={closeMetricSheet}
                onViewRecords={metricSheet?.drilldown ? openMetricRecords : undefined}
            />

            {drilldown ? (
                <DetailModal
                    visible
                    title={drilldown.title}
                    subtitle={drilldown.subtitle}
                    records={drilldown.records}
                    onClose={closeDrilldown}
                />
            ) : null}

            <PickListSheet
                visible={pickSheet != null}
                title="提醒"
                subtitle="點一則看相關交易"
                sections={reminderSections}
                emptyText="沒有提醒"
                onClose={() => setPickSheet(null)}
                onSelect={onPickSelect}
            />

            <RecurringManageSheet
                visible={recurringManageVisible}
                charges={managedRecurring}
                summary={recurringSummary}
                onClose={closeRecurringManage}
                onViewTransactions={onManagedRecurringView}
                onSetStatus={setRecurringChargeStatus}
            />

            <DataQualityManageSheet
                visible={dataQualityManageVisible}
                report={dataQualityCenter}
                onClose={closeDataQualityCenter}
                onOpenItem={openDataQualityItem}
                onSetStatus={setDataQualityItemStatus}
            />

            <UntaggedReviewSheet
                visible={untaggedVisible}
                groups={untaggedGroups}
                totalCount={dataQuality.untagged.count}
                totalAmountTwd={dataQuality.untagged.amountTwd}
                share={dataQuality.untagged.share}
                onClose={() => setUntaggedVisible(false)}
                onOpenGroup={(group) => {
                    setUntaggedVisible(false);
                    setDrilldown(buildUntaggedGroupDrilldown(group));
                }}
                onViewAll={() => {
                    setUntaggedVisible(false);
                    openUntaggedDrilldown();
                }}
            />
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.surface },
    content: {
        paddingVertical: 8,
        paddingHorizontal: 16,
        paddingBottom: 40,
        gap: 10,
    },
    filterSection: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 2,
    },
    filterControl: { flex: 1 },
    controlLabel: {
        color: colors.onSurfaceVariant,
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.6,
        minWidth: 28,
    },
    inlineHelper: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.textMuted,
        marginBottom: 8,
    },
});