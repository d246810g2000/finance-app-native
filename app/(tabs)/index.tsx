
import React, { useMemo, useState, useCallback, useEffect, memo } from 'react';
import { View, Text, ScrollView, Dimensions, Pressable, StyleSheet, Modal, TouchableWithoutFeedback } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { BarChart, LineChartBicolor } from 'react-native-gifted-charts';
import Animated, { FadeInDown, FadeInLeft } from 'react-native-reanimated';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { filterAndSortRecords } from '../../services/financeService';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { PERSONAL_ACCOUNTS, SHARED_ACCOUNTS, ASSET_CLASSES } from '../../constants';
import { TransformedRecord } from '../../types';
import { AppColors, SHADOWS, RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import DateRangeSelector from '../../components/DateRangeSelector';
import { endOfMonth, startOfMonth } from '../../utils/dateUtils';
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
import { loadExcludedAccounts, saveExcludedAccounts } from '../../services/accountConfigService';
import { buildHistoricalPeriods } from '../../viewModels/assetViewModel';
import { buildAccountTableData, buildDashboardAggregation, buildKpiRecords } from '../../viewModels/dashboardViewModel';
import AccountSettingsModal from '../../components/account/AccountSettingsModal';
import { useBottomSheetSwipe } from '../../components/ui/useBottomSheetSwipe';
import BottomSheetGestureWrapper from '../../components/ui/BottomSheetGestureWrapper';
import { useRouter } from 'expo-router';
import { useFinanceUI } from '../../context/FinanceUIContext';

const SCREEN_WIDTH = Dimensions.get('window').width;

type AccountViewType = 'all' | 'personal' | 'shared';

// ─── Summary Card ───
const SummaryCard = memo(function SummaryCard({ title, value, previousValue, isPercentage, invertColor, onPress, index, fullWidth, colors, styles }: {
    title: string; value: number; previousValue: number;
    isPercentage?: boolean; invertColor?: boolean; onPress?: () => void; index?: number; fullWidth?: boolean;
    colors: AppColors; styles: DashboardStyles;
}) {
    const diff = value - previousValue;
    const pctChange = previousValue !== 0
        ? ((diff / Math.abs(previousValue)) * 100).toFixed(1)
        : (diff > 0 ? '∞' : (diff < 0 ? '-∞' : '0'));
    const isPositive = diff > 0;
    const isNegative = diff < 0;
    let changeColor: string = colors.textMuted;
    if (invertColor) {
        if (isPositive) changeColor = colors.red;
        else if (isNegative) changeColor = colors.green;
    } else {
        if (isPositive) changeColor = colors.green;
        else if (isNegative) changeColor = colors.red;
    }
    const displayValue = isPercentage ? `${value.toFixed(1)}%` : `$${Math.round(value).toLocaleString()}`;
    const arrow = isPositive ? '↑' : isNegative ? '↓' : '−';
    const iconMap: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
        '資產': 'wallet-outline', '收入': 'arrow-up-circle-outline', '支出': 'arrow-down-circle-outline',
        '現金結餘率': 'pie-chart-outline', '日均消費': 'cafe-outline',
    };
    const accentMap: Record<string, string> = {
        '資產': colors.primary, '收入': colors.green, '支出': colors.red,
        '現金結餘率': colors.blue, '日均消費': colors.yellow,
    };

    return (
        <Animated.View entering={FadeInDown.delay((index || 0) * 80).springify()} style={[styles.summaryCardContainer, fullWidth ? { width: '100%' } : { width: '48%' }]}>
            <Pressable
                disabled={!onPress}
                onPress={onPress}
                accessibilityRole={onPress ? 'button' : 'text'}
                accessibilityLabel={`${title} ${displayValue}，${arrow}${Math.abs(diff).toFixed(1)}%，點擊查看詳細`}
                style={({ pressed }) => [
                    styles.summaryCardWrapper,
                    pressed && onPress ? { opacity: 0.88, transform: [{ scale: 0.97 }] } : null,
                ]}
            >
                <View style={[styles.summaryCardInner, { borderColor: colors.outlineVariant }]}>
                    <View style={[styles.summaryAccentStrip, { backgroundColor: accentMap[title] || colors.primary }]} />
                    <View style={styles.summaryCardBody}>
                        <View style={styles.summaryCardHeader}>
                            <IconCircle
                                name={iconMap[title] || 'stats-chart-outline'}
                                color={accentMap[title] || colors.primary}
                                size={34}
                                iconSize={18}
                            />
                            <Text style={styles.summaryCardTitle}>{title}</Text>
                        </View>
                        <Text style={styles.summaryCardValue} numberOfLines={1} adjustsFontSizeToFit selectable>
                            {displayValue}
                        </Text>
                        {!isNaN(previousValue) ? (
                            <View style={styles.summaryCardChange}>
                                <View style={[
                                    styles.summaryCardBadge,
                                    { backgroundColor: isPositive ? (invertColor ? colors.redLight : colors.greenLight) : (invertColor ? colors.greenLight : colors.redLight) }
                                ]}>
                                    <Text style={[styles.summaryCardChangeText, { color: changeColor }]}>
                                        {arrow} {isPercentage ? `${Math.abs(diff).toFixed(1)}%` : `${pctChange}%`}
                                    </Text>
                                </View>
                                <Text style={styles.summaryCardChangeLabel}>vs 上期</Text>
                            </View>
                        ) : null}
                    </View>
                </View>
            </Pressable>
        </Animated.View>
    );
});

type AccountGroupForRatio = {
    category: string;
    totalBalance: number;
};

const ScopeNote = memo(function ScopeNote({
    colors,
    styles,
    splitProjects,
}: {
    colors: AppColors;
    styles: DashboardStyles;
    splitProjects?: string[];
}) {
    const [expanded, setExpanded] = useState(false);
    const splitLabel = splitProjects && splitProjects.length > 0
        ? splitProjects.join('、')
        : '尚未在預算設定勾選';

    return (
        <View style={styles.scopeNoteWrap}>
            <Pressable
                onPress={() => setExpanded((value) => !value)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel="收支口徑說明"
                style={({ pressed }) => [styles.scopeNoteHeader, pressed && { opacity: 0.7 }]}
            >
                <Ionicons name="information-circle-outline" size={16} color={colors.onSurfaceVariant} />
                <Text style={styles.scopeNoteTitle}>收支已按個人份額計算</Text>
                <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={colors.textMuted}
                />
            </Pressable>
            {expanded ? (
                <View style={styles.scopeNoteBody}>
                    <Text style={styles.scopeNoteLine}>收入只算所得；代付回款、期初餘額、轉帳不計入。</Text>
                    <Text style={styles.scopeNoteLine}>支出不含代付與轉帳，代墊未收回另外在健檢頁顯示。</Text>
                    <Text style={styles.scopeNoteLine}>分帳專案（{splitLabel}）以 50% 計入。</Text>
                    <Text style={styles.scopeNoteLine}>投資股票只有進共享帳戶時才折半。</Text>
                    <Text style={styles.scopeNoteLine}>帳戶餘額與淨資產永遠是實際金額。</Text>
                    <Text style={styles.scopeNoteLine}>現金結餘率＝（收入 − 支出）÷ 收入。</Text>
                </View>
            ) : null}
        </View>
    );
});

const AccountRatioPanel = memo(function AccountRatioPanel({
    groups,
    colors,
    assetClassColors,
}: {
    groups: AccountGroupForRatio[];
    colors: AppColors;
    assetClassColors: Record<string, string>;
}) {
    const assetGroups = useMemo(
        () => groups.filter(g => g.category !== '負債' && Math.abs(g.totalBalance) > 0),
        [groups]
    );
    const totalAssets = useMemo(
        () => assetGroups.reduce((sum, g) => sum + Math.abs(g.totalBalance), 0),
        [assetGroups]
    );
    const liabilityGroup = useMemo(
        () => groups.find(g => g.category === '負債'),
        [groups]
    );
    const totalLiabilities = liabilityGroup ? Math.abs(liabilityGroup.totalBalance) : 0;
    const hasLiabilities = totalLiabilities > 0;
    const liabilityPercentage = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;
    const liabilityDisplayHeight = Math.min(Math.max(liabilityPercentage, 15), 90);

    return (
        <Animated.View entering={FadeInLeft.duration(300).springify().damping(15)} style={{ paddingHorizontal: 20, height: 420, flexDirection: 'row', width: '100%' }}>
            {hasLiabilities ? (
                <View style={{ flex: 0.8, justifyContent: 'flex-end', marginRight: 0 }}>
                    <View style={{
                        height: `${liabilityDisplayHeight}%`,
                        minHeight: 100,
                        backgroundColor: assetClassColors['負債'],
                        borderTopLeftRadius: RADIUS.sheet,
                        borderBottomLeftRadius: RADIUS.sheet,
                        padding: 16,
                        paddingTop: 24,
                        justifyContent: 'flex-start',
                    }}>
                        <Text style={{ color: colors.textPrimary, fontSize: 28, fontWeight: '800', opacity: 0.8, letterSpacing: -1, fontVariant: ['tabular-nums'] }} selectable>
                            {Math.round(liabilityPercentage)}%
                        </Text>
                        <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: '600', opacity: 0.6, marginTop: 4 }}>
                            負債
                        </Text>
                    </View>
                </View>
            ) : null}

            <View style={{
                flex: 2,
                borderTopLeftRadius: RADIUS.sheet,
                borderTopRightRadius: RADIUS.sheet,
                borderBottomRightRadius: RADIUS.sheet,
                borderBottomLeftRadius: hasLiabilities ? 0 : RADIUS.sheet,
                overflow: 'hidden',
                flexDirection: 'column',
            }}>
                {assetGroups.map(group => {
                    const percentage = totalAssets > 0 ? (Math.abs(group.totalBalance) / totalAssets) * 100 : 0;
                    if (percentage === 0) return null;
                    return (
                        <View key={`ratio-${group.category}`} style={{
                            height: `${percentage}%`,
                            backgroundColor: assetClassColors[group.category],
                            justifyContent: 'flex-start',
                            padding: 16,
                            paddingTop: 24,
                        }}>
                            {percentage > 12 ? (
                                <View>
                                    <Text style={{ color: colors.textPrimary, fontSize: 36, fontWeight: '800', opacity: 0.8, letterSpacing: -1, lineHeight: 38, fontVariant: ['tabular-nums'] }} selectable>
                                        {Math.round(percentage)}%
                                    </Text>
                                    <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: '600', opacity: 0.7, marginTop: 2 }}>
                                        {group.category}
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                                    <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '800', opacity: 0.8, fontVariant: ['tabular-nums'] }} selectable>
                                        {Math.round(percentage)}%
                                    </Text>
                                    <Text style={{ color: colors.textPrimary, fontSize: 12, fontWeight: '600', opacity: 0.7, paddingBottom: 1 }}>
                                        {group.category}
                                    </Text>
                                </View>
                            )}
                        </View>
                    );
                })}
            </View>
        </Animated.View>
    );
});

// ─── Account Tree Sub-components (memoized for smooth expand/collapse) ───

interface AccountInfo {
    name: string;
    balance: number;
    originalCategory: string;
}

interface AccountSubGroupData {
    name: string;
    accounts: AccountInfo[];
    totalBalance: number;
}

interface AccountGroupData {
    category: string;
    accounts: AccountInfo[];
    subGroups: AccountSubGroupData[];
    isCollapsed: boolean;
    totalBalance: number;
    percentage: number;
}

type DashboardStyles = ReturnType<typeof createStyles>;

const AccountRow = memo(function AccountRow({
    account,
    colors,
    styles,
    onPress,
}: {
    account: AccountInfo;
    colors: AppColors;
    styles: DashboardStyles;
    onPress: (name: string) => void;
}) {
    return (
        <Pressable
            onPress={() => onPress(account.name)}
            style={({ pressed }) => [styles.accountRow, pressed && styles.accountRowPressed]}
            accessibilityRole="button"
            accessibilityLabel={`${account.name}，餘額 ${Math.abs(account.balance).toLocaleString()} 元`}
        >
            <View style={styles.accountNameWrap}>
                <Text style={styles.accountName} numberOfLines={1}>{account.name}</Text>
            </View>
            <View style={styles.accountAmountWrap}>
                <Text style={[styles.accountAmount, { color: account.balance >= 0 ? colors.green : colors.red }]}> 
                    {account.balance < 0 ? '-' : ''}{Math.abs(account.balance).toLocaleString()}
                </Text>
            </View>
        </Pressable>
    );
});

const AccountSubGroupCard = memo(function AccountSubGroupCard({
    sub,
    accentColor,
    isExpanded,
    colors,
    styles,
    onToggle,
    onAccountPress,
}: {
    sub: AccountSubGroupData;
    accentColor: string;
    isExpanded: boolean;
    colors: AppColors;
    styles: DashboardStyles;
    onToggle: (subId: string) => void;
    onAccountPress: (name: string) => void;
}) {
    const subId = sub.name;
    return (
        <View style={[styles.subGroupCard, SHADOWS.sm]}>
            <View style={[styles.accentStrip, { backgroundColor: accentColor }]} />
            <Pressable
                onPress={() => onToggle(subId)}
                android_ripple={{ color: colors.statePressed, borderless: false }}
                style={({ pressed }) => [pressed && styles.subGroupHeaderPressed]}
                accessibilityRole="button"
                accessibilityLabel={`${sub.name}，合計 ${Math.abs(sub.totalBalance).toLocaleString()} 元，${isExpanded ? '收起' : '展開'}帳戶`}
                accessibilityState={{ expanded: isExpanded }}
            >
                <View style={styles.subGroupHeader}>
                    <View style={styles.subGroupHeaderLeft}>
                        <View style={styles.subGroupIconCircle}>
                            <Ionicons name="wallet-outline" size={18} color={accentColor} />
                        </View>
                        <View style={styles.subGroupNameWrap}>
                            <Text style={[styles.subGroupName, { color: accentColor }]} numberOfLines={1}>
                                {sub.name}
                            </Text>
                            {!isExpanded && (
                                <Text style={styles.subGroupPreview} numberOfLines={1}>
                                    {sub.accounts.length > 0 ? sub.accounts.map(a => a.name).join('、') : '無帳戶'}
                                </Text>
                            )}
                        </View>
                    </View>
                    <View style={styles.amountAlignRight}>
                        <Text style={[styles.subGroupAmount, { color: accentColor }]}>
                            {sub.totalBalance >= 0 ? '' : '⊖ '}{Math.abs(sub.totalBalance).toLocaleString()}
                        </Text>
                    </View>
                </View>
            </Pressable>

            {isExpanded && (
                <View style={styles.accountListWrap}>
                    <View style={styles.accountDivider} />
                    {sub.accounts.map(acc => (
                        <AccountRow
                            key={acc.name}
                            account={acc}
                            colors={colors}
                            styles={styles}
                            onPress={onAccountPress}
                        />
                    ))}
                </View>
            )}
        </View>
    );
});

const AccountGroupCard = memo(function AccountGroupCard({
    group,
    accentColor,
    expandedSubGroups,
    colors,
    typography: typo,
    styles,
    onToggleGroup,
    onToggleSubGroup,
    onAccountPress,
}: {
    group: AccountGroupData;
    accentColor: string;
    expandedSubGroups: Record<string, boolean>;
    colors: AppColors;
    typography: ReturnType<typeof useAppTheme>['typography'];
    styles: DashboardStyles;
    onToggleGroup: (category: string) => void;
    onToggleSubGroup: (subId: string) => void;
    onAccountPress: (name: string) => void;
}) {
    const uniqueCategories = useMemo(
        () => Array.from(new Set(group.accounts.map(a => a.originalCategory))).join('、'),
        [group.accounts]
    );

    return (
        <View>
            <View style={[
                styles.groupCard,
                { backgroundColor: group.isCollapsed ? colors.surfaceContainer : accentColor },
                group.isCollapsed && SHADOWS.sm,
            ]}>
                <Pressable
                    onPress={() => onToggleGroup(group.category)}
                    android_ripple={{ color: colors.statePressed, borderless: false, radius: 200 }}
                    style={({ pressed }) => [pressed && styles.groupCardPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`${group.category}，合計 ${Math.abs(group.totalBalance).toLocaleString()} 元，${group.isCollapsed ? '展開' : '收起'}分類`}
                    accessibilityState={{ expanded: !group.isCollapsed }}
                >
                    <View style={styles.groupCardInner}>
                        <View style={styles.groupCardLeft}>
                            {group.isCollapsed ? (
                                <>
                                    <View style={styles.groupTitleRow}>
                                        <Text style={[typo.body, styles.groupTitle, { color: colors.textPrimary }]}>
                                            {group.category}
                                        </Text>
                                        {group.accounts.length > 0 && (
                                            <View style={styles.groupCountBadge}>
                                                <Text style={[styles.groupCountText, { color: accentColor }]}>
                                                    {group.accounts.length} 筆資產
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    {group.accounts.length > 0 && (
                                        <Text style={styles.groupSubtitle} numberOfLines={1}>{uniqueCategories}</Text>
                                    )}
                                </>
                            ) : (
                                <View style={styles.groupTitleRow}>
                                    <Text style={[typo.body, styles.groupTitle, { color: colors.textPrimary }]}>
                                        {group.category}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <View style={styles.amountAlignRight}>
                            <Text style={styles.groupAmount}>
                                {group.totalBalance >= 0 ? '' : '⊖ '}{Math.abs(group.totalBalance).toLocaleString()}
                            </Text>
                        </View>
                    </View>
                </Pressable>
            </View>

            {!group.isCollapsed && group.subGroups.length > 0 && (
                <View style={styles.subGroupList}>
                    {group.subGroups.map(sub => {
                        const subId = `${group.category}-${sub.name}`;
                        const isSubExpanded = !!expandedSubGroups[subId];
                        return (
                            <AccountSubGroupCard
                                key={subId}
                                sub={{ ...sub, name: subId }}
                                accentColor={accentColor}
                                isExpanded={isSubExpanded}
                                colors={colors}
                                styles={styles}
                                onToggle={onToggleSubGroup}
                                onAccountPress={onAccountPress}
                            />
                        );
                    })}
                </View>
            )}
        </View>
    );
});

export default function DashboardScreen() {
    const { records, recordIndex } = useFinanceRecords();
    const { budgetConfig } = useFinanceSettings();
    const { colors, typography, assetClassColors } = useAppTheme();
    const isFocused = useIsFocused();
    const { pageAction, clearPageAction } = useFinanceUI();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const navigation = useNavigation();
    const router = useRouter();
    const [accountViewType, setAccountViewType] = useState<AccountViewType>('personal');
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set(Object.keys(ASSET_CLASSES)));
    const [expandedSubGroups, setExpandedSubGroups] = useState<Record<string, boolean>>({});
    const [showRatioView, setShowRatioView] = useState(false);

    const [excludedAccounts, setExcludedAccounts] = useState<string[]>([]);
    const [isAccountSettingsVisible, setIsAccountSettingsVisible] = useState(false);

    React.useEffect(() => {
        loadExcludedAccounts().then(setExcludedAccounts);
    }, []);

    const handleSaveExcludedAccounts = (newExclusions: string[]) => {
        setExcludedAccounts(newExclusions);
        saveExcludedAccounts(newExclusions);
    };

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
                    subLabel={`淨存額 $${(periodSummary.totalIncome - periodSummary.totalExpense).toLocaleString()}`}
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
                    onSave={handleSaveExcludedAccounts}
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
                                        <Text style={{ fontWeight: '700', color: wealthProjection.monthlyCash >= 0 ? colors.green : colors.red }}>${Math.round(wealthProjection.monthlyCash).toLocaleString()}</Text>
                                        ／月 推算（含家庭總額）：
                                    </Text>

                                    <View style={[styles.projectionGrid, SHADOWS.sm]}>
                                        <View style={styles.projectionCol}>
                                            <Text style={styles.projectionLabel}>半年後</Text>
                                            <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${Math.round(periodSummary.totalBalance + wealthProjection.monthlyCash * 6).toLocaleString()}</Text>
                                        </View>
                                        <View style={styles.projectionCol}>
                                            <Text style={styles.projectionLabel}>一年後</Text>
                                            <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${Math.round(periodSummary.totalBalance + wealthProjection.monthlyCash * 12).toLocaleString()}</Text>
                                        </View>
                                        <View style={styles.projectionColLast}>
                                            <Text style={styles.projectionLabel}>五年後</Text>
                                            <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${Math.round(periodSummary.totalBalance + wealthProjection.monthlyCash * 60).toLocaleString()}</Text>
                                        </View>
                                    </View>

                                    <Text style={[typography.bodySm, styles.projectionFoot, { color: colors.textMuted }]}>
                                        個人份額口徑：${Math.round(wealthProjection.monthlyShare).toLocaleString()}／月（共同專案與投資已折半，僅供對照）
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
                                                width={SCREEN_WIDTH - 60}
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
                                            ${Math.round(data.endBalance).toLocaleString()}
                                        </Text>
                                    </View>

                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>總收入</Text>
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${Math.round(data.income).toLocaleString()}</Text>
                                    </View>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>總支出</Text>
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${Math.round(data.expense).toLocaleString()}</Text>
                                    </View>
                                    <View style={styles.statDivider} />
                                    <View style={[styles.statRow, { marginBottom: 0 }]}>
                                        <Text style={styles.statLabel}>淨變化</Text>
                                        <Text style={{ color: data.net >= 0 ? colors.green : colors.red, fontWeight: '700' }}>
                                            {data.net >= 0 ? '+' : '-'}${Math.abs(Math.round(data.net)).toLocaleString()}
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
                                                width={SCREEN_WIDTH - 60}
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
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${Math.round(data.income).toLocaleString()}</Text>
                                    </View>
                                    <View style={styles.statRow}>
                                        <Text style={styles.statLabel}>總支出</Text>
                                        <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>${Math.round(data.expense).toLocaleString()}</Text>
                                    </View>
                                    <View style={styles.statDivider} />
                                    <View style={[styles.statRow, { marginBottom: 0 }]}>
                                        <Text style={styles.statLabel}>淨存額</Text>
                                        <Text style={{ color: data.net >= 0 ? colors.green : colors.red, fontWeight: '700' }}>
                                            {data.net >= 0 ? '+' : '-'}${Math.abs(Math.round(data.net)).toLocaleString()}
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

const createStyles = (colors: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.surface },
    emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surface, padding: 20 },
    filterSection: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingTop: 8,
        paddingBottom: 0,
        gap: 8,
    },
    controlLabel: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
    accountViewToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 14, gap: 12 },
    accountViewCopy: { flex: 1 },
    accountViewTitle: { color: colors.onSurface, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
    accountViewSubtitle: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '600', marginTop: 3 },
    summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8, gap: 14 },
    summaryCardContainer: { marginBottom: 0 },
    summaryCardWrapper: { ...withContinuousRadius(RADIUS.md), backgroundColor: colors.surface },
    summaryCardInner: {
        flexDirection: 'row',
        backgroundColor: colors.surfaceContainer,
        ...withContinuousRadius(RADIUS.md),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        minHeight: 124,
        overflow: 'hidden',
    },
    summaryAccentStrip: { width: 3 },
    summaryCardBody: { flex: 1, padding: 14, justifyContent: 'space-between', gap: 4 },
    summaryCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
    summaryCardTitle: { color: colors.onSurfaceVariant, fontSize: 13, fontWeight: '700', letterSpacing: -0.1 },
    summaryCardValue: { color: colors.onSurface, fontSize: 24, fontWeight: '800', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
    summaryCardChange: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 6 },
    summaryCardBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: RADIUS.xs },
    summaryCardChangeText: { fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums'] },
    summaryCardChangeLabel: { color: colors.onSurfaceVariant, fontSize: 11, fontWeight: '500' },
    tapHint: { fontSize: 11, color: colors.onSurfaceVariant, marginTop: 8, textAlign: 'right', fontWeight: '500' },
    scopeNoteWrap: {
        marginHorizontal: 16,
        marginTop: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: RADIUS.sm,
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
    },
    scopeNoteHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
    scopeNoteTitle: { flex: 1, fontSize: 12, fontWeight: '700', color: colors.onSurfaceVariant },
    scopeNoteBody: { gap: 4, paddingTop: 4, paddingBottom: 2 },
    scopeNoteLine: { fontSize: 11, lineHeight: 16, color: colors.textMuted },
    modalChartCard: {
        backgroundColor: colors.surfaceContainer,
        marginHorizontal: 16,
        marginTop: 20,
        ...withContinuousRadius(RADIUS.md),
        padding: 20,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
    },
    chartYLabel: { color: colors.onSurfaceVariant, fontSize: 10, fontWeight: '500' },
    chartXLabel: { color: colors.onSurfaceVariant, fontSize: 10, fontWeight: '500' },
    chartEmpty: { color: colors.onSurfaceVariant, textAlign: 'center', paddingVertical: 40 },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 16 },
    legendItem: { flexDirection: 'row', alignItems: 'center' },
    legendDot: { width: 12, height: 12, borderRadius: 4, marginRight: 6 },
    legendText: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '500' },
    accountGroup: { backgroundColor: 'transparent' },
    accountGroupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineVariant, minHeight: 48 },
    accountGroupTitle: { color: colors.onSurface, fontSize: 14, fontWeight: '800' },
    accountBalance: { fontSize: 14, fontWeight: '800', flexShrink: 0, fontVariant: ['tabular-nums'] },
    distBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceVariant, marginBottom: 16 },
    catRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'transparent', minHeight: 40 },
    catRowLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    catDot: { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
    catName: { color: colors.onSurface, fontSize: 14, fontWeight: '500' },
    catRowRight: { flexDirection: 'row', alignItems: 'center' },
    catAmount: { color: colors.onSurface, fontSize: 14, fontWeight: '700', marginRight: 10, fontVariant: ['tabular-nums'] },
    catPct: { color: colors.onSurfaceVariant, fontSize: 12, width: 45, textAlign: 'right', fontWeight: '500' },
    accountListContainer: { marginHorizontal: 20, gap: 12 },
    groupCard: {
        borderRadius: 20,
        overflow: 'hidden',
    },
    groupCardPressed: { opacity: 0.8 },
    groupCardInner: {
        paddingLeft: 28,
        paddingRight: 20,
        paddingVertical: 18,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    groupCardLeft: { flex: 1, marginRight: 12 },
    groupTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
    groupTitle: { fontSize: 18, fontWeight: '700' },
    groupCountBadge: {
        backgroundColor: colors.primaryContainer,
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    groupCountText: { fontSize: 10, fontWeight: '700' },
    groupSubtitle: { color: colors.textMuted, fontSize: 12 },
    groupAmount: { fontSize: 22, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.5 },
    amountAlignRight: { alignItems: 'flex-end', flexShrink: 0 },
    subGroupList: { paddingTop: 12, gap: 12 },
    subGroupCard: {
        borderRadius: 16,
        backgroundColor: colors.surfaceContainer,
        overflow: 'hidden',
    },
    accentStrip: {
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        width: 6,
        zIndex: 1,
    },
    subGroupHeaderPressed: { backgroundColor: colors.surfaceVariant },
    subGroupHeader: {
        paddingLeft: 24,
        paddingRight: 20,
        paddingVertical: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    subGroupHeaderLeft: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12 },
    subGroupIconCircle: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.primaryContainer,
        justifyContent: 'center',
        alignItems: 'center',
    },
    subGroupNameWrap: { flex: 1, marginRight: 8 },
    subGroupName: { fontSize: 16, fontWeight: '700' },
    subGroupPreview: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
    subGroupAmount: { fontSize: 17, fontWeight: '800' },
    accountListWrap: {
        paddingLeft: 24,
        paddingRight: 20,
        paddingBottom: 20,
        paddingTop: 6,
        gap: 12,
    },
    accountDivider: { height: 1, backgroundColor: colors.divider, marginBottom: 8 },
    accountRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 10,
    },
    accountRowPressed: { opacity: 0.7 },
    accountNameWrap: { flex: 1, marginRight: 12 },
    accountName: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
    accountAmountWrap: { alignItems: 'flex-end', flexShrink: 0 },
    accountAmount: { fontSize: 16, fontWeight: '800' },
    // Bottom-sheet modal shared styles
    modalSheet: {
        backgroundColor: colors.surface,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        paddingBottom: 40,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        borderBottomWidth: 0,
    },
    modalHandleBar: {
        width: 40,
        height: 5,
        backgroundColor: colors.border,
        borderRadius: 3,
        alignSelf: 'center',
        marginTop: 12,
        marginBottom: 8,
    },
    modalScrollContent: { padding: 16, paddingBottom: 40 },
    projectionCard: {
        backgroundColor: colors.primaryContainer,
        borderRadius: 16,
        padding: 20,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
    },
    projectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    projectionIcon: { marginRight: 8 },
    projectionDesc: { marginBottom: 16, lineHeight: 20 },
    projectionFoot: { marginTop: 12, lineHeight: 18 },
    projectionGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: colors.surfaceContainer,
        padding: 12,
        borderRadius: 12,
    },
    projectionCol: { alignItems: 'center', flex: 1, borderRightWidth: 1, borderRightColor: colors.divider },
    projectionColLast: { alignItems: 'center', flex: 1 },
    projectionLabel: { color: colors.textMuted, fontSize: 12, marginBottom: 4 },
    chartCard: {
        backgroundColor: colors.surfaceContainer,
        borderRadius: 16,
        paddingVertical: 16,
        paddingHorizontal: 10,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.divider,
        alignItems: 'center',
    },
    chartCardTitle: { alignSelf: 'flex-start', marginLeft: 16, marginBottom: 12 },
    modalLegendRow: { flexDirection: 'row', justifyContent: 'center', marginBottom: 16, gap: 16 },
    modalLegendEntry: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    legendDotRound: { width: 8, height: 8, borderRadius: 4 },
    legendDotSquare: { width: 8, height: 8, borderRadius: 2 },
    modalLegendText: { color: colors.textMuted, fontSize: 11 },
    periodCard: {
        backgroundColor: colors.surfaceContainer,
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
    },
    periodCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    statRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    statDivider: { height: 1, backgroundColor: colors.divider, marginVertical: 8 },
    statLabel: { color: colors.textMuted, fontSize: 13 },
    statValue: { color: colors.textPrimary, fontWeight: '600' },
    rateBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
    rateText: { fontWeight: '800', fontSize: 13 },
});
