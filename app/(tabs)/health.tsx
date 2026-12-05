import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LineChartBicolor } from 'react-native-gifted-charts';
import { useIsFocused } from 'expo-router/react-navigation';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useAppTheme } from '../../context/ThemeContext';
import { formatInteger } from '../../utils/format';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { useIdleReady } from '../../hooks/useIdleReady';
import AppPressable from '../../components/ui/AppPressable';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import {
    HEALTH_SCORE_WEIGHTS,
    shiftMonth,
    type HealthInsight,
    type RecurringCharge,
} from '../../services/financialHealthService';
import { formatRecurringCadence } from '../../services/recurringCharges';
import { buildHealthScreenData, type HealthDashboard } from '../../viewModels/healthViewModel';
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
} from '../../viewModels/healthDrilldown';
import { buildDataQualityReport, groupUntaggedRecords } from '../../services/dataQualityService';
import UntaggedReviewSheet from '../../components/health/UntaggedReviewSheet';
import PickListSheet from '../../components/health/PickListSheet';
import { buildInvestmentValuation, formatValuationDate } from '../../services/investmentValuationService';
import { loadStockInfoCache, type StockInfoCache } from '../../services/stockInfoService';
import { loadStockPriceCache, type StockPriceCache } from '../../services/stockPriceService';
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS } from '../../constants';
import PageChrome from '../../components/layout/PageChrome';
import UnifiedDateNavigator from '../../components/layout/UnifiedDateNavigator';
import MonthPickerModal from '../../components/layout/MonthPickerModal';
import SegmentedControl from '../../components/ui/SegmentedControl';
import EmptyState from '../../components/ui/EmptyState';
import CashflowSankeyChart from '../../components/health/CashflowSankeyChart';
import DetailModal from '../../components/DetailModal';

type AccountViewType = 'all' | 'personal' | 'shared';
type HealthStyles = ReturnType<typeof createStyles>;

const SCORE_PARTS = [
    ['生活結餘', 'livingSurplus', HEALTH_SCORE_WEIGHTS.livingSurplus],
    ['支出波動', 'stability', HEALTH_SCORE_WEIGHTS.stability],
    ['預算暴衝', 'spendControl', HEALTH_SCORE_WEIGHTS.spendControl],
    ['住房固定', 'housingBurden', HEALTH_SCORE_WEIGHTS.housingBurden],
    ['投資投入', 'investmentHabit', HEALTH_SCORE_WEIGHTS.investmentHabit],
] as const;

function money(value: number): string {
    const sign = value < 0 ? '-' : '';
    return `${sign}$${formatInteger(Math.abs(value))}`;
}

function pct(value: number | null, digits = 1): string {
    return value === null || Number.isNaN(value) ? '—' : `${value.toFixed(digits)}%`;
}

function deltaLabel(value: number | null): string {
    if (value === null) return '—';
    if (value === 0) return '±0%';
    const arrow = value > 0 ? '↑' : value < 0 ? '↓' : '−';
    return `${arrow}${Math.abs(value).toFixed(0)}%`;
}

function monthShort(monthKey: string): string {
    return monthKey.slice(5);
}

function shortDate(ymd: string): string {
    const parts = ymd.split('/');
    if (parts.length !== 3) return ymd;
    return `${Number(parts[1])}/${Number(parts[2])}`;
}

const INSIGHT_BADGE: Record<HealthInsight['severity'], string> = {
    danger: '警示',
    warning: '注意',
    info: '提醒',
};

const RECURRING_PREVIEW = 4;

export default function HealthScreen() {
    const { width } = useWindowDimensions();
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { records } = useFinanceRecords();
    const { budgets, budgetConfig, excludedAccounts, customMappings } = useFinanceSettings();
    const isFocused = useIsFocused();
    const [targetMonth, setTargetMonth] = useState(() => new Date());
    const [showMonthPicker, setShowMonthPicker] = useState(false);
    const [ownership, setOwnership] = useState<AccountViewType>('all');
    const [drilldown, setDrilldown] = useState<HealthDrilldownResult | null>(null);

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

    // 資料品質與月份無關：一律看全部期間，只排除設定中隱藏的帳戶。
    const dataQuality = useFocusedMemo(
        isFocused,
        () => buildDataQualityReport(records, { excludedAccounts }),
        [records, excludedAccounts],
    );

    // 報價快取非同步載入；沒有報價時淨資產維持帳面值。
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
    const [pickSheet, setPickSheet] = useState<'reminders' | 'recurring' | null>(null);
    const untaggedGroups = useMemo(
        () => (untaggedVisible ? groupUntaggedRecords(records, { excludedAccounts }) : []),
        [untaggedVisible, records, excludedAccounts],
    );

    const chartWidth = Math.max(240, width - 32 - 20);
    const monthLabel = `${targetMonth.getFullYear()}年 ${targetMonth.getMonth() + 1}月`;
    const onPrev = useCallback(() => setTargetMonth((date) => shiftMonth(date, -1)), []);
    const onNext = useCallback(() => setTargetMonth((date) => shiftMonth(date, 1)), []);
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

    useEffect(() => {
        setDrilldown(null);
        setPickSheet(null);
    }, [ownership, targetMonth]);

    const openScoreDrilldown = useCallback((scoreKey: keyof typeof dashboard.health.breakdown) => {
        const rows = scoreKey === 'housingBurden' ? accountScopedRows : scopedRows;
        openDrilldown(buildScoreDrilldown({
            scoreKey,
            score: dashboard.health.breakdown[scoreKey],
            rows,
            targetMonth,
            budgetConfig,
            budgets,
        }));
    }, [accountScopedRows, budgetConfig, budgets, dashboard.health.breakdown, openDrilldown, scopedRows, targetMonth]);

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
        openDrilldown(buildKpiDrilldown({ kind, rows: scopedRows, targetMonth }));
    }, [openDrilldown, scopedRows, targetMonth]);

    const openCategoryDrilldown = useCallback((category: string) => {
        openDrilldown(buildCategoryDrilldown({ category, rows: scopedRows, targetMonth }));
    }, [openDrilldown, scopedRows, targetMonth]);

    const openSplitDrilldown = useCallback((
        kind: 'livingIncome' | 'livingExpense' | 'investmentIncome' | 'investmentExpense',
    ) => {
        openDrilldown(buildCashFlowSplitDrilldown({ kind, rows: scopedRows, targetMonth }));
    }, [openDrilldown, scopedRows, targetMonth]);

    const openAdvanceDrilldown = useCallback(() => {
        openDrilldown(buildAdvanceDrilldown({ summary: advance }));
    }, [advance, openDrilldown]);

    const openRecurringDrilldown = useCallback((charge: RecurringCharge) => {
        openDrilldown(buildRecurringDrilldown({ charge, rows: scopedRows }));
    }, [openDrilldown, scopedRows]);

    const openReminders = useCallback(() => {
        const insights = dashboard.insights;
        const upcoming = dashboard.upcoming;
        if (insights.length === 1 && upcoming.length === 0) {
            openInsightDrilldown(insights[0]);
            return;
        }
        if (insights.length === 0 && upcoming.length === 1) {
            const charge = dashboard.recurring.find((item) => item.id === upcoming[0].chargeId);
            if (charge) {
                openRecurringDrilldown(charge);
                return;
            }
        }
        setPickSheet('reminders');
    }, [dashboard.insights, dashboard.upcoming, dashboard.recurring, openInsightDrilldown, openRecurringDrilldown]);

    const onPickSelect = useCallback((id: string) => {
        setPickSheet(null);
        if (id.startsWith('insight:')) {
            const insight = dashboard.insights.find((item) => item.id === id.slice('insight:'.length));
            if (insight) openInsightDrilldown(insight);
            return;
        }
        if (id.startsWith('upcoming:')) {
            const charge = dashboard.recurring.find((item) => item.id === id.slice('upcoming:'.length));
            if (charge) openRecurringDrilldown(charge);
            return;
        }
        const charge = dashboard.recurring.find((item) => item.id === id);
        if (charge) openRecurringDrilldown(charge);
    }, [dashboard.insights, dashboard.recurring, openInsightDrilldown, openRecurringDrilldown]);

    // 資料品質是全部期間，不加「個人／共享」前綴，避免誤解成當月數字。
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

    const scoreColor = useCallback((score: number | null) => {
        if (score === null) return colors.textMuted;
        if (score >= 75) return colors.green;
        if (score >= 50) return colors.yellow;
        return colors.red;
    }, [colors]);

    const chartsReady = useIdleReady(isFocused && !dashboard.health.insufficientData);
    const topCategory = dashboard.structure[0];
    const canOpenReminders = dashboard.insights.length + dashboard.upcoming.length > 0;
    const recurringPreview = dashboard.recurring.slice(0, RECURRING_PREVIEW);
    const reminderHint = dashboard.insights.length > 0 && dashboard.upcoming.length > 0
        ? `即將 ${dashboard.upcoming.length}`
        : undefined;
    const reminderValue = dashboard.insights.length > 0
        ? `${dashboard.insights.length} 則`
        : dashboard.upcoming.length > 0
            ? `${dashboard.upcoming.length} 筆即將`
            : '沒有';
    const reminderSections = [
        {
            key: 'insights',
            label: dashboard.insights.length ? '規則提醒' : undefined,
            items: dashboard.insights.map((insight) => ({
                id: `insight:${insight.id}`,
                title: insight.title,
                subtitle: insight.detail,
                badge: INSIGHT_BADGE[insight.severity],
            })),
        },
        {
            key: 'upcoming',
            label: dashboard.upcoming.length ? '即將扣款（45 天內）' : undefined,
            items: dashboard.upcoming.map((payment) => ({
                id: `upcoming:${payment.chargeId}`,
                title: payment.merchant,
                subtitle: `${payment.date} · ${payment.source === 'periodic' ? '週期' : '偵測'}`,
                trailing: money(payment.amount),
                trailingColor: colors.red,
            })),
        },
    ];
    const recurringSections = [{
        key: 'recurring',
        items: dashboard.recurring.map((charge) => ({
            id: charge.id,
            title: charge.merchant,
            subtitle: `${formatRecurringCadence(charge)} · ${charge.occurrences} 次 · 下次 ${shortDate(charge.nextDate)}`,
            trailing: money(charge.amount),
            trailingColor: colors.red,
            badge: charge.source === 'periodic' ? '週期' : '偵測',
        })),
    }];

    return (
        <View style={styles.root}>
            <PageChrome>
                <UnifiedDateNavigator
                    dateLabel={monthLabel}
                    subLabel={scopeLabel}
                    onPrev={onPrev}
                    onNext={onNext}
                    onCenterPress={() => setShowMonthPicker(true)}
                />
            </PageChrome>
            <MonthPickerModal
                visible={showMonthPicker}
                selected={targetMonth}
                onClose={() => setShowMonthPicker(false)}
                onSelect={(monthStart) => {
                    setTargetMonth(monthStart);
                    setShowMonthPicker(false);
                }}
            />

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.filterSection}>
                    <Text style={styles.controlLabel}>帳戶範圍</Text>
                    <View style={styles.filterControl}>
                        <SegmentedControl
                            options={[
                                { value: 'all', label: '全部', icon: 'apps-outline' },
                                { value: 'personal', label: '個人', icon: 'person-outline' },
                                { value: 'shared', label: '共享', icon: 'people-outline' },
                            ]}
                            value={ownership}
                            onChange={setOwnership}
                            variant="filter"
                            accessibilityLabel="帳戶範圍篩選"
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
                        <View style={styles.kpiCard}>
                            <View style={styles.kpiRow}>
                                <KpiMetric
                                    label="收入"
                                    value={money(dashboard.health.kpi.income)}
                                    valueColor={colors.green}
                                    onPress={() => openKpiDrilldown('income')}
                                    styles={styles}
                                />
                                <View style={styles.kpiDivider} />
                                <KpiMetric
                                    label="支出"
                                    value={money(dashboard.health.kpi.expense)}
                                    valueColor={colors.red}
                                    onPress={() => openKpiDrilldown('expense')}
                                    styles={styles}
                                />
                                <View style={styles.kpiDivider} />
                                <KpiMetric
                                    label="結餘"
                                    value={money(dashboard.health.kpi.net)}
                                    valueColor={dashboard.health.kpi.net >= 0 ? colors.green : colors.red}
                                    onPress={() => openKpiDrilldown('net')}
                                    styles={styles}
                                />
                                <View style={styles.kpiDivider} />
                                <KpiMetric
                                    label="分數"
                                    value={dashboard.health.score === null ? '—' : String(dashboard.health.score)}
                                    valueColor={scoreColor(dashboard.health.score)}
                                    styles={styles}
                                />
                            </View>
                            <View style={styles.scoreStrip}>
                                {SCORE_PARTS.map(([label, key, max], index) => {
                                    const value = dashboard.health.breakdown[key];
                                    const ratio = max > 0 ? value / max : 0;
                                    const tone = scoreColor(ratio * 100);
                                    return (
                                        <React.Fragment key={key}>
                                            {index > 0 ? <View style={styles.scoreDivider} /> : null}
                                            <AppPressable
                                                onPress={() => openScoreDrilldown(key)}
                                                style={styles.scoreCell}
                                                pressedStyle={styles.pressed}
                                                haptic="light"
                                                accessibilityRole="button"
                                                accessibilityLabel={`${label} ${value} 分，滿分 ${max}`}
                                            >
                                                <Text style={styles.scoreCellLabel} numberOfLines={1}>{label}</Text>
                                                <Text style={[styles.scoreCellValue, { color: tone }]}>{value}</Text>
                                                <View style={styles.scoreCellTrack}>
                                                    <View
                                                        style={[
                                                            styles.scoreCellFill,
                                                            { width: `${Math.min(100, ratio * 100)}%`, backgroundColor: tone },
                                                        ]}
                                                    />
                                                </View>
                                            </AppPressable>
                                        </React.Fragment>
                                    );
                                })}
                            </View>
                        </View>

                        <CashflowSankeyChart data={dashboard.cashflowSankey} height={200} />

                        <View style={styles.glanceGrid}>
                            <GlanceTile
                                icon="home-outline"
                                label="生活結餘"
                                value={money(dashboard.cashFlowSplit.livingNet)}
                                valueColor={dashboard.cashFlowSplit.livingNet >= 0 ? colors.green : colors.red}
                                onPress={() => openSplitDrilldown('livingExpense')}
                                colors={colors}
                                styles={styles}
                            />
                            <GlanceTile
                                icon="trending-up-outline"
                                label="投資結餘"
                                value={money(dashboard.cashFlowSplit.investmentNet)}
                                valueColor={dashboard.cashFlowSplit.investmentNet >= 0 ? colors.green : colors.red}
                                onPress={() => openSplitDrilldown('investmentExpense')}
                                colors={colors}
                                styles={styles}
                            />
                            <GlanceTile
                                icon="pie-chart-outline"
                                label="現金結餘率"
                                value={pct(dashboard.savings.averageRate, 0)}
                                hint="近 12 個月合計"
                                colors={colors}
                                styles={styles}
                            />
                            <GlanceTile
                                icon="calendar-outline"
                                label="日均支出"
                                value={money(dashboard.behavior.avgDaily)}
                                hint={`${dashboard.behavior.txnCount} 筆`}
                                colors={colors}
                                styles={styles}
                            />
                            <GlanceTile
                                icon="pricetag-outline"
                                label={topCategory?.name ?? '主要支出'}
                                value={topCategory ? `${Math.round(topCategory.pct)}%` : '—'}
                                hint={topCategory?.deltaPct == null ? undefined : `${deltaLabel(topCategory.deltaPct)} 上月`}
                                onPress={topCategory ? () => openCategoryDrilldown(topCategory.name) : undefined}
                                colors={colors}
                                styles={styles}
                            />
                            <GlanceTile
                                icon="notifications-outline"
                                label="提醒"
                                value={reminderValue}
                                hint={reminderHint}
                                valueColor={dashboard.insights.length > 0
                                    ? colors.red
                                    : dashboard.upcoming.length > 0
                                        ? colors.yellow
                                        : colors.textMuted}
                                onPress={canOpenReminders ? openReminders : undefined}
                                colors={colors}
                                styles={styles}
                            />
                        </View>

                        {dashboard.recurring.length > 0 ? (
                            <View style={styles.summaryCard}>
                                <View style={styles.sparkHeader}>
                                    <Text style={styles.sparkTitle}>固定扣款</Text>
                                    <Text style={styles.sparkHint}>
                                        {dashboard.recurring.filter((item) => item.source === 'periodic').length} 筆週期
                                        {dashboard.recurring.some((item) => item.source === 'inferred')
                                            ? ` · ${dashboard.recurring.filter((item) => item.source === 'inferred').length} 筆偵測`
                                            : ''}
                                    </Text>
                                </View>
                                {recurringPreview.map((charge, index) => (
                                    <AppPressable
                                        key={charge.id}
                                        onPress={() => openRecurringDrilldown(charge)}
                                        style={[styles.recurringRow, index > 0 ? styles.divider : null]}
                                        pressedStyle={styles.pressed}
                                        haptic="light"
                                        accessibilityRole="button"
                                        accessibilityLabel={`${charge.merchant} ${money(charge.amount)}，查看歷次扣款`}
                                    >
                                        <View style={styles.recurringTop}>
                                            <Text style={styles.recurringName} numberOfLines={1}>{charge.merchant}</Text>
                                            <Text style={styles.recurringAmount}>{money(charge.amount)}</Text>
                                        </View>
                                        <Text style={styles.recurringMeta} numberOfLines={1}>
                                            {charge.source === 'periodic' ? '週期' : '偵測'}
                                            {' · '}
                                            {formatRecurringCadence(charge)}
                                            {' · '}
                                            {charge.occurrences} 次
                                            {' · 下次 '}
                                            {shortDate(charge.nextDate)}
                                        </Text>
                                    </AppPressable>
                                ))}
                                {dashboard.recurring.length > RECURRING_PREVIEW ? (
                                    <AppPressable
                                        onPress={() => setPickSheet('recurring')}
                                        style={styles.listExpandButton}
                                        pressedStyle={styles.pressed}
                                        haptic="light"
                                        accessibilityRole="button"
                                        accessibilityLabel={`查看全部 ${dashboard.recurring.length} 筆固定扣款`}
                                    >
                                        <Text style={styles.expandButtonText}>
                                            查看全部 {dashboard.recurring.length} 筆
                                        </Text>
                                    </AppPressable>
                                ) : null}
                            </View>
                        ) : null}

                        {advance.paidCount > 0 || netWorth ? (
                            <View style={styles.qualityGrid}>
                                {advance.paidCount > 0 ? (
                                    <QualityTile
                                        icon="swap-horizontal-outline"
                                        label="代墊未回收"
                                        value={`$${formatInteger(Math.abs(advance.outstanding))}`}
                                        valueColor={advance.outstanding > 0 ? colors.yellow : colors.textMuted}
                                        hint={
                                            advance.outstanding >= 0
                                                ? `已墊 $${formatInteger(advance.paidTotal)} · 收回 $${formatInteger(advance.recoveredTotal)}${advance.oldestOutstandingDays !== null ? ` · 最久 ${advance.oldestOutstandingDays} 天` : ''}`
                                                : `收回比墊出多 $${formatInteger(Math.abs(advance.outstanding))}`
                                        }
                                        onPress={openAdvanceDrilldown}
                                        colors={colors}
                                        styles={styles}
                                    />
                                ) : null}
                                {netWorth ? (
                                    <QualityTile
                                        icon="trending-up-outline"
                                        label={valuation.hasHoldings && valuation.pricedCount > 0 ? '淨資產（含市值）' : '帳面淨資產'}
                                        value={money(
                                            valuation.hasHoldings && valuation.pricedCount > 0
                                                ? netWorth.end.netWorth + valuation.unrealizedPnl
                                                : netWorth.end.netWorth,
                                        )}
                                        valueColor={netWorth.rate === null
                                            ? colors.textPrimary
                                            : netWorth.rate >= 0 ? colors.green : colors.red}
                                        hint={[
                                            netWorth.rate === null
                                                ? '帳面成長 —'
                                                : `${netWorth.rate >= 0 ? '+' : ''}${netWorth.rate.toFixed(1)}% 帳面成長`,
                                            valuation.hasHoldings && valuation.pricedCount > 0
                                                ? `未實現 ${money(valuation.unrealizedPnl)}${formatValuationDate(valuation.asOfDate) ? `（${formatValuationDate(valuation.asOfDate)} 收盤）` : ''}`
                                                : null,
                                            valuation.unpricedCount > 0 ? `${valuation.unpricedCount} 檔缺價以成本計` : null,
                                            netWorth.isPartial ? '本月至今' : null,
                                        ].filter(Boolean).join(' · ')}
                                        colors={colors}
                                        styles={styles}
                                    />
                                ) : null}
                            </View>
                        ) : null}

                        <View style={styles.qualitySection}>
                            <View style={styles.sparkHeader}>
                                <Text style={styles.sparkTitle}>資料品質</Text>
                                <Text style={styles.sparkHint}>全部期間 · 不影響上方 KPI</Text>
                            </View>
                            <View style={styles.qualityGrid}>
                                <QualityTile
                                    icon="copy-outline"
                                    label="重複候選"
                                    value={`${dataQuality.duplicateGroups.length} 組`}
                                    valueColor={dataQuality.duplicateGroups.length > 0 ? colors.yellow : colors.green}
                                    hint={dataQuality.duplicateGroups.length > 0
                                        ? `${dataQuality.duplicateRecordCount} 筆 · 點開逐組比對`
                                        : '沒有發現重複'}
                                    onPress={dataQuality.duplicateGroups.length > 0 ? openDuplicateDrilldown : undefined}
                                    colors={colors}
                                    styles={styles}
                                />
                                <QualityTile
                                    icon="pricetags-outline"
                                    label="未標專案"
                                    value={`${dataQuality.untagged.count} 筆`}
                                    valueColor={dataQuality.untagged.count > 0 ? colors.yellow : colors.green}
                                    hint={dataQuality.untagged.count > 0
                                        ? `$${formatInteger(dataQuality.untagged.amountTwd)} · 佔支出 ${pct(dataQuality.untagged.share * 100, 0)} · 點開看是哪幾類`
                                        : '支出都已標專案'}
                                    onPress={dataQuality.untagged.count > 0 ? () => setUntaggedVisible(true) : undefined}
                                    colors={colors}
                                    styles={styles}
                                />
                            </View>
                        </View>

                        <ExpenseMix
                            items={dashboard.structure}
                            colors={colors}
                            styles={styles}
                            onOpenCategory={openCategoryDrilldown}
                        />

                        <View style={styles.summaryCard}>
                            <View style={styles.sparkHeader}>
                                <Text style={styles.sparkTitle}>近一年結餘</Text>
                                <Text style={styles.sparkHint}>每月收支差</Text>
                            </View>
                            {chartsReady ? (
                                <LineChartBicolor
                                    data={dashboard.cashflowYear.map((item) => ({
                                        value: item.remainder,
                                        label: monthShort(item.monthKey),
                                    }))}
                                    width={Math.max(200, chartWidth - 28)}
                                    height={88}
                                    spacing={Math.max(22, (chartWidth - 28) / 14)}
                                    initialSpacing={4}
                                    endSpacing={4}
                                    color={colors.green}
                                    colorNegative={colors.red}
                                    thickness={2}
                                    hideDataPoints
                                    hideRules
                                    hideYAxisText
                                    yAxisThickness={0}
                                    xAxisThickness={0}
                                    yAxisLabelWidth={0}
                                    labelsExtraHeight={4}
                                    xAxisLabelTextStyle={styles.chartAxis}
                                />
                            ) : (
                                <View style={styles.sparkPlaceholder} />
                            )}
                        </View>
                    </>
                )}
            </ScrollView>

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
                title={pickSheet === 'recurring' ? '固定扣款' : '提醒'}
                subtitle={pickSheet === 'recurring'
                    ? '點一列看歷次扣款。週期來自 AndroMoney，偵測只是候選'
                    : '點一則看相關交易'}
                sections={pickSheet === 'recurring' ? recurringSections : reminderSections}
                emptyText={pickSheet === 'recurring' ? '沒有固定扣款' : '沒有提醒'}
                onClose={() => setPickSheet(null)}
                onSelect={onPickSelect}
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

function KpiMetric({
    label,
    value,
    valueColor,
    onPress,
    styles,
}: {
    label: string;
    value: string;
    valueColor: string;
    onPress?: () => void;
    styles: HealthStyles;
}) {
    const body = (
        <>
            <Text style={styles.kpiLabel}>{label}</Text>
            <Text
                style={[styles.kpiValue, { color: valueColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
            >
                {value}
            </Text>
        </>
    );
    if (!onPress) {
        return (
            <View style={styles.kpiMetric} accessibilityLabel={`${label} ${value}`}>
                {body}
            </View>
        );
    }
    return (
        <AppPressable
            onPress={onPress}
            style={styles.kpiMetric}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${label} ${value}`}
        >
            {body}
        </AppPressable>
    );
}

function GlanceTile({
    icon,
    label,
    value,
    hint,
    valueColor,
    onPress,
    colors,
    styles,
}: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    value: string;
    hint?: string;
    valueColor?: string;
    onPress?: () => void;
    colors: AppColors;
    styles: HealthStyles;
}) {
    const body = (
        <>
            <Ionicons name={icon} size={16} color={colors.primary} />
            <Text style={styles.glanceLabel} numberOfLines={1}>{label}</Text>
            <Text style={[styles.glanceValue, valueColor ? { color: valueColor } : null]} numberOfLines={1}>{value}</Text>
            {hint ? <Text style={styles.glanceHint} numberOfLines={1}>{hint}</Text> : null}
        </>
    );
    if (!onPress) {
        return <View style={styles.glanceTile}>{body}</View>;
    }
    return (
        <AppPressable
            onPress={onPress}
            style={styles.glanceTile}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${label} ${value}${hint ? `，${hint}` : ''}`}
        >
            {body}
        </AppPressable>
    );
}

function QualityTile({
    icon,
    label,
    value,
    hint,
    valueColor,
    onPress,
    colors,
    styles,
}: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    value: string;
    hint?: string;
    valueColor?: string;
    onPress?: () => void;
    colors: AppColors;
    styles: HealthStyles;
}) {
    const body = (
        <>
            <View style={styles.qualityHeader}>
                <Ionicons name={icon} size={15} color={colors.onSurfaceVariant} />
                <Text style={styles.qualityLabel} numberOfLines={1}>{label}</Text>
                {onPress ? (
                    <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
                ) : null}
            </View>
            <Text style={[styles.qualityValue, valueColor ? { color: valueColor } : null]} numberOfLines={1}>
                {value}
            </Text>
            {hint ? <Text style={styles.qualityHint} numberOfLines={2}>{hint}</Text> : null}
        </>
    );
    if (!onPress) {
        return <View style={styles.qualityTile}>{body}</View>;
    }
    return (
        <AppPressable
            onPress={onPress}
            style={styles.qualityTile}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${label} ${value}${hint ? `，${hint}` : ''}`}
        >
            {body}
        </AppPressable>
    );
}

function ExpenseMix({
    items,
    colors,
    styles,
    onOpenCategory,
}: {
    items: HealthDashboard['structure'];
    colors: AppColors;
    styles: HealthStyles;
    onOpenCategory: (category: string) => void;
}) {
    const top = items.slice(0, 3);
    const total = items.reduce((sum, item) => sum + item.amount, 0);
    const shown = top.reduce((sum, item) => sum + item.amount, 0);
    const rest = Math.max(0, total - shown);
    const segments = [
        ...top.map((item, index) => ({
            key: item.name,
            name: item.name,
            amount: item.amount,
            color: [colors.primary, colors.green, colors.yellow][index] ?? colors.primary,
            pressable: true,
        })),
        ...(rest > 0 ? [{ key: '其他', name: '其他', amount: rest, color: colors.outlineVariant, pressable: false }] : []),
    ];
    if (total <= 0) return null;
    return (
        <View style={styles.summaryCard}>
            <Text style={styles.sparkTitle}>支出占比</Text>
            <View style={styles.mixTrack}>
                {segments.map((segment) => (
                    <View
                        key={segment.key}
                        style={[styles.mixSegment, { flex: segment.amount, backgroundColor: segment.color }]}
                    />
                ))}
            </View>
            <View style={styles.mixLegend}>
                {segments.map((segment) => {
                    const label = `${segment.name} ${Math.round((segment.amount / total) * 100)}%`;
                    if (!segment.pressable) {
                        return <Text key={segment.key} style={styles.mixLegendText}>{label}</Text>;
                    }
                    return (
                        <AppPressable
                            key={segment.key}
                            onPress={() => onOpenCategory(segment.name)}
                            pressedStyle={styles.pressed}
                            haptic="light"
                            accessibilityRole="button"
                            accessibilityLabel={`查看${segment.name}支出明細`}
                        >
                            <Text style={styles.mixLegendText}>{label}</Text>
                        </AppPressable>
                    );
                })}
            </View>
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.surface },
    pressed: { opacity: 0.55 },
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
    sectionHeader: { marginTop: 14, marginBottom: 2 },
    kpiCard: {
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingTop: 10,
        paddingBottom: 8,
        paddingHorizontal: 6,
    },
    kpiRow: { flexDirection: 'row', alignItems: 'center' },
    kpiMetric: { flex: 1, alignItems: 'center', gap: 2, minWidth: 0, paddingHorizontal: 2 },
    kpiLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
    kpiValue: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
    kpiDivider: { width: StyleSheet.hairlineWidth, height: 22, backgroundColor: colors.outlineVariant },
    scoreStrip: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
        paddingTop: 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.divider,
    },
    scoreCell: { flex: 1, alignItems: 'center', gap: 3, minWidth: 0, paddingHorizontal: 2 },
    scoreCellLabel: { fontSize: 10, fontWeight: '600', color: colors.textMuted },
    scoreCellValue: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
    scoreCellTrack: {
        width: '72%',
        height: 3,
        borderRadius: 2,
        overflow: 'hidden',
        backgroundColor: colors.divider,
    },
    scoreCellFill: { height: '100%', borderRadius: 2 },
    scoreDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: colors.outlineVariant },
    inlineHelper: {
        fontSize: 12,
        lineHeight: 18,
        color: colors.textMuted,
        marginBottom: 8,
    },
    cardStack: { gap: 10 },
    summaryCard: {
        backgroundColor: colors.surfaceContainer,
        ...withContinuousRadius(RADIUS.md),
        padding: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        overflow: 'hidden',
    },
    glanceGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    glanceTile: {
        flexBasis: '30%',
        flexGrow: 1,
        minHeight: 84,
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingHorizontal: 10,
        paddingVertical: 10,
        gap: 2,
    },
    glanceLabel: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
    glanceValue: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, fontVariant: ['tabular-nums'] },
    glanceHint: { fontSize: 11, color: colors.textMuted },
    qualityGrid: { flexDirection: 'row', gap: 8 },
    qualitySection: { marginTop: 12, gap: 6 },
    qualityTile: {
        flex: 1,
        minHeight: 96,
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingHorizontal: 12,
        paddingVertical: 12,
        gap: 3,
    },
    qualityHeader: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 18 },
    qualityLabel: { flex: 1, fontSize: 11, fontWeight: '600', color: colors.textMuted },
    qualityValue: { fontSize: 18, fontWeight: '800', color: colors.textPrimary, fontVariant: ['tabular-nums'] },
    qualityHint: { fontSize: 10, lineHeight: 14, color: colors.textMuted },
    mixTrack: {
        flexDirection: 'row',
        height: 10,
        borderRadius: 5,
        overflow: 'hidden',
        backgroundColor: colors.divider,
        marginTop: 10,
        marginBottom: 8,
    },
    mixSegment: { height: '100%' },
    mixLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    mixLegendText: { fontSize: 12, color: colors.textSecondary },
    sparkHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 },
    sparkTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    sparkHint: { fontSize: 11, color: colors.textMuted },
    recurringRow: { paddingVertical: 10 },
    recurringTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    recurringName: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: '600', color: colors.textPrimary },
    recurringAmount: { fontSize: 14, fontWeight: '700', color: colors.red, fontVariant: ['tabular-nums'] },
    recurringMeta: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
    sparkPlaceholder: { height: 88 },
    breakdownList: {
        marginTop: 4,
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.divider,
    },
    breakdownRow: { flexDirection: 'row', alignItems: 'center', minHeight: 26 },
    breakdownLabel: { width: 72, fontSize: 12, color: colors.textSecondary },
    breakdownPoints: { width: 42, textAlign: 'right', fontSize: 11, color: colors.textMuted },
    expandButton: {
        alignSelf: 'flex-start',
        minHeight: 36,
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
        paddingVertical: 4,
    },
    expandButtonText: { fontSize: 13, fontWeight: '600', color: colors.primary, marginRight: 2 },
    metricsBlock: {
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.divider,
    },
    metricsRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    metricsRowDivider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: colors.divider,
        marginVertical: 12,
    },
    metricItem: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
    metricLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
    metricValue: {
        fontSize: 16,
        fontWeight: '800',
        letterSpacing: -0.3,
        fontVariant: ['tabular-nums'],
        width: '100%',
        textAlign: 'center',
    },
    metricDividerV: {
        width: StyleSheet.hairlineWidth,
        height: 36,
        backgroundColor: colors.divider,
        marginHorizontal: 8,
    },
    listExpandButton: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 4,
    },
    panel: {
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingHorizontal: 14,
        paddingVertical: 4,
        marginBottom: 4,
    },
    chartCard: {
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingHorizontal: 10,
        paddingTop: 12,
        paddingBottom: 8,
        overflow: 'hidden',
        marginBottom: 4,
    },
    chartAxis: { color: colors.textMuted, fontSize: 9 },
    chartLoading: {
        minHeight: 220,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
    },
    chartLoadingTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginTop: 10 },
    chartLoadingSub: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
    metricSelector: { marginBottom: 0 },
    cardTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, marginHorizontal: 6, marginBottom: 6 },
    categoryChips: { flexDirection: 'row', gap: 8, marginBottom: 10 },
    categoryChip: {
        flex: 1,
        minHeight: 40,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 8,
        ...withContinuousRadius(RADIUS.sm),
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
    },
    categoryChipActive: { backgroundColor: colors.primaryContainer, borderColor: colors.outlineVariant },
    categoryChipText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
    categoryChipTextActive: { color: colors.primary },
    valueRow: {
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    rowLabel: { flex: 1, minWidth: 0, fontSize: 14, color: colors.textSecondary, marginRight: 8 },
    rowValue: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, fontVariant: ['tabular-nums'] },
    structureTrackFull: {
        height: 6,
        backgroundColor: colors.divider,
        borderRadius: 3,
        overflow: 'hidden',
        marginTop: 2,
    },
    structureFill: { height: '100%', maxWidth: '100%', backgroundColor: colors.primary, borderRadius: 3 },
    barRow: { minHeight: 36, flexDirection: 'row', alignItems: 'center' },
    barLabel: { width: 62, fontSize: 11, color: colors.textSecondary },
    barAmount: { width: 48, textAlign: 'right', fontSize: 11, fontWeight: '600', color: colors.textPrimary },
    statRow: { flexDirection: 'row', marginBottom: 14 },
    stat: { flex: 1, alignItems: 'center' },
    statLabel: { fontSize: 10, color: colors.textMuted, marginBottom: 3 },
    statValue: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
});
