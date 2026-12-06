import React, { useMemo, useCallback, useState, useEffect } from 'react';
import {
    View, Text, Pressable, Modal, StyleSheet,
    TouchableWithoutFeedback, ScrollView, InteractionManager,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors, RADIUS } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import ModalBackdrop from '../../components/ui/ModalBackdrop';
import SheetHandle from '../../components/ui/SheetHandle';
import SegmentedControl from '../../components/ui/SegmentedControl';
import { useBottomSheetSwipe } from '../../hooks/useBottomSheetSwipe';
import BottomSheetGestureWrapper from '../../components/ui/BottomSheetGestureWrapper';
import { transformRecord } from '../../services/records/recordTransform';
import { getCategoryForAccount } from '../../services/core/attribution';
import { Ionicons } from '@expo/vector-icons';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { formatNumber } from '../../utils/format';
import { getSettingsForCard } from '../../services/reconciliation/creditCardSettingsService';
import { useRouter } from 'expo-router';
import { reconciliationPath } from '../reconciliation/reconciliationRoutes';
import { buildAccountInvestmentSummary } from './accountInvestmentViewModel';
import { loadStockPriceCache, type StockPriceCache } from '../../services/investment/stockPriceService';
import { loadStockInfoCache, type StockInfoCache } from '../../services/investment/stockInfoService';
import { useIdleReady } from '../../hooks/useIdleReady';
import {
    buildAccountPeriodLedger,
    type AccountDisplayRecord,
} from './accountDetailViewModel';
import { AccountRecordRow, AccountRecordSeparator } from './components/AccountRecordRow';
import AccountInvestmentSummaryCard from './components/AccountInvestmentSummaryCard';

interface AccountDetailModalProps {
    visible: boolean;
    accountName: string;
    onClose: () => void;
    onOpenInvestment?: (accountName: string) => void;
    /** sheet：既有 bottom sheet；page：Stack 全頁。 */
    presentation?: 'sheet' | 'page';
}

const EMPTY_ACCOUNT_DATA = {
    displayRecords: [] as AccountDisplayRecord[],
    totalBalance: 0,
};

const LIST_CONTENT_STYLE = { paddingBottom: 40 } as const;

const PERIOD_OPTIONS: { value: 'year' | 'month'; label: string }[] = [
    { value: 'year', label: '年' },
    { value: 'month', label: '月' },
];

export default function AccountDetailModal({
    visible,
    accountName,
    onClose,
    onOpenInvestment,
    presentation = 'sheet',
}: AccountDetailModalProps) {
    const { colors, typography } = useAppTheme();
    const insets = useSafeAreaInsets();
    const isPage = presentation === 'page';
    const styles = useMemo(
        () => createStyles(colors, typography, isPage),
        [colors, typography, isPage],
    );
    const { records: rawRecords, recordIndex } = useFinanceRecords();
    const { customMappings, creditCardSettings } = useFinanceSettings();
    const router = useRouter();
    const [viewMode, setViewMode] = useState<'year' | 'month'>('month');
    const [currentDate, setCurrentDate] = useState(() => new Date());
    const [selectedRecord, setSelectedRecord] = useState<AccountDisplayRecord | null>(null);
    const [accountData, setAccountData] = useState(EMPTY_ACCOUNT_DATA);
    const [stockPriceCache, setStockPriceCache] = useState<StockPriceCache | null>(null);
    const [stockInfoCache, setStockInfoCache] = useState<StockInfoCache | null>(null);
    const swipe = useBottomSheetSwipe(onClose, visible, { disableSheetSwipe: true });
    const investmentReady = useIdleReady(visible);

    const isCreditCard = useMemo(
        () => getCategoryForAccount(accountName, customMappings) === '信用卡',
        [accountName, customMappings]
    );
    const cardSettings = useMemo(
        () => getSettingsForCard(creditCardSettings, accountName),
        [creditCardSettings, accountName]
    );

    useEffect(() => {
        if (visible) {
            setCurrentDate(new Date());
            Promise.all([loadStockPriceCache(), loadStockInfoCache()]).then(([prices, info]) => {
                setStockPriceCache(prices);
                setStockInfoCache(info);
            });
        } else {
            setAccountData(EMPTY_ACCOUNT_DATA);
            setSelectedRecord(null);
        }
    }, [visible]);

    const shiftDate = useCallback((direction: -1 | 1) => {
        setCurrentDate(prev => {
            const next = new Date(prev);
            if (viewMode === 'year') next.setFullYear(next.getFullYear() + direction);
            else next.setMonth(next.getMonth() + direction);
            return next;
        });
    }, [viewMode]);

    const { periodStart, periodEnd } = useMemo(() => {
        const y = currentDate.getFullYear();
        const m = viewMode === 'year' ? 0 : currentDate.getMonth();
        const start = new Date(y, m, 1);
        const end = new Date(y, viewMode === 'year' ? 12 : m + 1, 0, 23, 59, 59, 999);
        return { periodStart: start, periodEnd: end };
    }, [currentDate, viewMode]);

    const dateDisplay = viewMode === 'year'
        ? `${currentDate.getFullYear()}-01-01 ~${currentDate.getFullYear()} -12 - 31`
        : `${currentDate.getFullYear()} -${String(currentDate.getMonth() + 1).padStart(2, '0')}-01 ~${currentDate.getFullYear()} -${String(currentDate.getMonth() + 1).padStart(2, '0')} -${String(periodEnd.getDate()).padStart(2, '0')} `;

    useEffect(() => {
        if (!visible) return;
        let cancelled = false;
        const task = InteractionManager.runAfterInteractions(() => {
            const next = buildAccountPeriodLedger({
                records: rawRecords,
                accountName,
                periodStart,
                periodEnd,
                recordIndex,
            });
            if (!cancelled) setAccountData(next);
        });
        return () => {
            cancelled = true;
            task.cancel?.();
        };
    }, [visible, rawRecords, recordIndex, accountName, periodStart, periodEnd]);

    const { displayRecords, totalBalance } = accountData;

    const investmentSummary = useMemo(() => {
        if (!investmentReady || !visible) return null;
        return buildAccountInvestmentSummary({
            records: rawRecords,
            account: accountName,
            priceCache: stockPriceCache,
            infoCache: stockInfoCache,
        });
    }, [investmentReady, visible, rawRecords, accountName, stockPriceCache, stockInfoCache]);

    const onSelectRecord = useCallback((item: AccountDisplayRecord) => {
        setSelectedRecord(item);
    }, []);

    const renderItem = useCallback(({ item }: { item: AccountDisplayRecord }) => (
        <AccountRecordRow
            item={item}
            accountName={accountName}
            colors={colors}
            styles={styles}
            onPress={onSelectRecord}
        />
    ), [accountName, colors, styles, onSelectRecord]);

    const keyExtractor = useCallback((item: AccountDisplayRecord, index: number) => {
        const id = item.id != null ? String(item.id) : '';
        return id || `account-row-${item.index}-${index}`;
    }, []);

    const renderSeparator = useCallback(
        () => <AccountRecordSeparator color={colors.outlineVariant as string} />,
        [colors.outlineVariant]
    );

    const selectedTransformed = useMemo(() => {
        if (!selectedRecord) return null;
        const trs = transformRecord(selectedRecord);
        return Array.isArray(trs) ? trs[0] : trs;
    }, [selectedRecord]);

    const sheet = (
                <BottomSheetGestureWrapper
                    swipe={swipe}
                    style={[styles.container, { paddingBottom: insets.bottom + 16, paddingTop: isPage ? insets.top : 0 }]}
                    header={(
                        <>
                            {isPage ? null : <SheetHandle />}
                            <View style={styles.header}>
                                <View style={styles.headerTop}>
                                    <Ionicons name="card" size={28} color={colors.primary} style={{ marginRight: 12 }} />
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.title} numberOfLines={1}>{accountName}</Text>
                                    </View>
                                    <Pressable
                                        style={styles.closeBtn}
                                        onPress={onClose}
                                        accessibilityRole="button"
                                        accessibilityLabel={isPage ? '返回' : '關閉帳戶明細'}
                                    >
                                        <Text style={styles.closeBtnText}>{isPage ? '返回' : '關閉'}</Text>
                                    </Pressable>
                                </View>

                                <View style={styles.headerRow}>
                                    <View style={styles.headerStatBox}>
                                        <Text style={styles.statLabel}>{investmentSummary ? '目前市值' : '當前餘額'}</Text>
                                        <Text style={[styles.statValue, { color: colors.green }]} selectable>
                                            {investmentSummary
                                                ? investmentSummary.marketValue === undefined
                                                    ? '待估值'
                                                    : `TW$ ${formatNumber(investmentSummary.marketValue)}`
                                                : `TW$ ${formatNumber(totalBalance)}`}
                                        </Text>
                                    </View>
                                </View>

                                {investmentSummary ? (
                                    <AccountInvestmentSummaryCard
                                        summary={investmentSummary}
                                        accountName={accountName}
                                        colors={colors}
                                        styles={styles}
                                        onOpenInvestment={onOpenInvestment}
                                    />
                                ) : null}

                                {investmentSummary ? (
                                    <Text style={styles.activityLabel}>資金異動</Text>
                                ) : null}

                                {isCreditCard ? (
                                    <View style={styles.reconEntryRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={styles.reconEntryLabel}>對帳</Text>
                                            <Text style={styles.reconEntryHint}>
                                                {cardSettings.statementGroup
                                                    ? `${cardSettings.statementGroup} · 每月 ${cardSettings.statementDay} 日`
                                                    : `每月 ${cardSettings.statementDay} 日結帳`}
                                            </Text>
                                        </View>
                                        <Pressable
                                            style={styles.reconBtn}
                                            onPress={() => router.push(reconciliationPath(accountName) as never)}
                                            accessibilityRole="button"
                                            accessibilityLabel="進入對帳模式"
                                        >
                                            <Ionicons name="checkmark-done-outline" size={16} color={colors.primary} />
                                            <Text style={styles.reconBtnText}>對帳</Text>
                                        </Pressable>
                                    </View>
                                ) : null}

                                <View style={styles.modeRow}>
                                    <SegmentedControl
                                        options={PERIOD_OPTIONS}
                                        value={viewMode}
                                        onChange={setViewMode}
                                        accessibilityLabel="檢視週期"
                                    />
                                </View>
                            </View>
                        </>
                    )}
                >
                    <View style={styles.navigatorContainer}>
                        <Pressable
                            onPress={() => shiftDate(-1)}
                            style={styles.navButton}
                            accessibilityRole="button"
                            accessibilityLabel="上一個期間"
                        >
                            <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
                        </Pressable>
                        <Text style={styles.navDateText}>{dateDisplay}</Text>
                        <Pressable
                            onPress={() => shiftDate(1)}
                            style={styles.navButton}
                            accessibilityRole="button"
                            accessibilityLabel="下一個期間"
                        >
                            <Ionicons name="chevron-forward" size={24} color={colors.textPrimary} />
                        </Pressable>
                    </View>

                    <View style={styles.listWrap}>
                        <FlashList
                            data={displayRecords}
                            renderItem={renderItem}
                            keyExtractor={keyExtractor}
                            contentContainerStyle={LIST_CONTENT_STYLE}
                            onScroll={swipe.handleScroll}
                            scrollEventThrottle={swipe.scrollEventThrottle}
                            ItemSeparatorComponent={renderSeparator}
                            ListEmptyComponent={
                                <View style={styles.emptyView}>
                                    <Text style={styles.emptyText}>無交易記錄</Text>
                                </View>
                            }
                        />
                    </View>

                    {selectedRecord && selectedTransformed ? (
                        <Modal visible transparent animationType="slide" onRequestClose={() => setSelectedRecord(null)}>
                            <ModalBackdrop colors={colors} style={styles.innerModalOverlay}>
                                <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedRecord(null)} />
                                <View style={styles.detailModal}>
                                    <View style={styles.detailHeader}>
                                        <View style={[styles.typeTag, {
                                            backgroundColor: selectedTransformed['記錄類型'] === '收入' || selectedTransformed['記錄類型'] === '轉入'
                                                ? colors.green
                                                : selectedTransformed['記錄類型'] === '轉帳' ? colors.blue : colors.red,
                                        }]}>
                                            <Text style={styles.typeTagText}>{selectedTransformed['記錄類型']}</Text>
                                        </View>
                                        <Text style={styles.detailTitle}>
                                            {selectedTransformed['商家'] || selectedTransformed['名稱'] || (selectedTransformed['主類別'] === '轉帳' ? '' : '未命名')}
                                        </Text>
                                        <Text style={[styles.detailAmount, selectedTransformed['金額'] >= 0 ? { color: colors.green } : { color: colors.red }]}>
                                            {formatNumber(selectedTransformed['金額'])}
                                        </Text>
                                    </View>
                                    <ScrollView style={styles.detailBody} contentContainerStyle={{ paddingBottom: 20 }}>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>日期時間</Text>
                                            <Text style={styles.detailValue}>{selectedTransformed['日期']} {selectedTransformed['時間']}</Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>分類</Text>
                                            <Text style={styles.detailValue}>
                                                {selectedTransformed['主類別']}{selectedTransformed['子類別'] ? ` - ${selectedTransformed['子類別']}` : ''}
                                            </Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>金額(原幣)</Text>
                                            <Text style={styles.detailValue}>{selectedRecord['幣別'] || 'TWD'} {selectedRecord['金額']}</Text>
                                        </View>
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>帳戶</Text>
                                            <Text style={styles.detailValue}>
                                                {selectedTransformed['記錄類型'] === '轉帳'
                                                    ? `${selectedRecord['付款(轉出)']} >> ${selectedRecord['收款(轉入)']}`
                                                    : selectedTransformed['帳戶']}
                                            </Text>
                                        </View>
                                        {selectedTransformed['專案'] ? (
                                            <View style={styles.detailRow}>
                                                <Text style={styles.detailLabel}>專案</Text>
                                                <Text style={styles.detailValue}>{selectedTransformed['專案']}</Text>
                                            </View>
                                        ) : null}
                                        <View style={styles.detailRow}>
                                            <Text style={styles.detailLabel}>備註/描述</Text>
                                            <Text style={styles.detailValue}>{selectedTransformed['描述'] || '無'}</Text>
                                        </View>
                                    </ScrollView>
                                </View>
                            </ModalBackdrop>
                        </Modal>
                    ) : null}
                </BottomSheetGestureWrapper>
    );

    if (isPage) {
        return (
            <View style={[styles.pageRoot, { backgroundColor: colors.surface }]}>
                {sheet}
            </View>
        );
    }

    return (
        <Modal visible={visible} animationType="none" transparent presentationStyle="overFullScreen">
            <ModalBackdrop colors={colors}>
                <TouchableWithoutFeedback onPress={onClose}>
                    <View style={styles.dismissArea} />
                </TouchableWithoutFeedback>
                {sheet}
            </ModalBackdrop>
        </Modal>
    );
}

const createStyles = (
    colors: AppColors,
    typography: ReturnType<typeof useAppTheme>['typography'],
    isPage = false,
) => StyleSheet.create({
    pageRoot: { flex: 1 },
    dismissArea: { flex: 1, width: '100%' },
    container: {
        backgroundColor: colors.surfaceContainer,
        borderTopLeftRadius: isPage ? 0 : RADIUS.sheet,
        borderTopRightRadius: isPage ? 0 : RADIUS.sheet,
        height: isPage ? '100%' : '90%',
        overflow: 'hidden',
        flex: isPage ? 1 : undefined,
    },

    header: {
        paddingHorizontal: 20,
        paddingVertical: 16,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.outlineVariant,
        backgroundColor: colors.surfaceContainer,
        borderTopLeftRadius: isPage ? 0 : RADIUS.sheet,
        borderTopRightRadius: isPage ? 0 : RADIUS.sheet,
    },
    headerTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 16, gap: 12 },
    title: { ...typography.h3, letterSpacing: -0.3, flex: 1 },
    closeBtn: { paddingHorizontal: 16, paddingVertical: 8, minHeight: 40, justifyContent: 'center', backgroundColor: colors.primaryContainer, borderRadius: RADIUS.full },
    closeBtnText: { color: colors.onPrimaryContainer, fontWeight: '700', fontSize: 14 },
    headerRow: { flexDirection: 'row', marginBottom: 16 },
    headerStatBox: { flex: 1, padding: 16, borderRadius: RADIUS.md, alignItems: 'center', backgroundColor: colors.greenLight, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
    statLabel: { ...typography.caption, color: colors.green },
    statValue: { fontSize: 20, fontWeight: '800', marginTop: 4, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
    investmentSummaryCard: { marginBottom: 14, padding: 12, borderRadius: RADIUS.md, backgroundColor: colors.surfaceVariant, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
    investmentSummaryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
    investmentSummaryTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    investmentSummaryTitle: { ...typography.subtitle, color: colors.textPrimary, fontWeight: '800' },
    investmentOpenButton: { flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 40, paddingHorizontal: 8 },
    investmentOpenButtonText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
    investmentMetricsRow: { flexDirection: 'row', gap: 8 },
    investmentMetric: { flex: 1, minWidth: 0 },
    investmentMetricLabel: { ...typography.caption, color: colors.textMuted },
    investmentMetricValue: { color: colors.textPrimary, fontSize: 14, fontWeight: '800', marginTop: 3, fontVariant: ['tabular-nums'] },
    investmentPnlRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineVariant },
    investmentPnlValue: { fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
    investmentSummaryHint: { ...typography.caption, color: colors.textMuted, marginTop: 8, lineHeight: 17 },
    activityLabel: { ...typography.caption, color: colors.textMuted, fontWeight: '800', marginBottom: 8 },
    reconEntryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 14,
        paddingHorizontal: 12,
        paddingVertical: 12,
        minHeight: 52,
        backgroundColor: colors.primaryContainer,
        borderRadius: RADIUS.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
    },
    reconEntryLabel: { ...typography.subtitle, fontWeight: '700', color: colors.textPrimary },
    reconEntryHint: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
    reconBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 14,
        paddingVertical: 8,
        minHeight: 40,
        backgroundColor: colors.surfaceContainer,
        borderRadius: RADIUS.full,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
    },
    reconBtnText: { color: colors.primary, fontWeight: '800', fontSize: 14 },
    modeRow: { paddingBottom: 4 },
    navigatorContainer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 12, backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineVariant },
    navDateText: { ...typography.body, fontWeight: '600', color: colors.textSecondary, flex: 1, textAlign: 'center' },
    navButton: { padding: 8, minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceVariant, borderRadius: RADIUS.full },
    listWrap: { flex: 1, minHeight: 120 },
    recordRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, minHeight: 56, backgroundColor: colors.surfaceContainer },
    iconContainer: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
    recordMain: { flex: 1, marginRight: 8 },
    recordTitle: { ...typography.body, fontWeight: '600', color: colors.textPrimary, marginBottom: 4 },
    recordDate: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
    recordRight: { alignItems: 'flex-end' },
    amountBalanceRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
    recordAmount: { ...typography.body, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
    recordBalance: { fontSize: 13, color: colors.textSecondary, fontWeight: '500', fontVariant: ['tabular-nums'] },
    recordTarget: { ...typography.caption, marginTop: 4 },
    separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineVariant, marginHorizontal: 20 },
    emptyView: { alignItems: 'center', paddingVertical: 60 },
    emptyText: { ...typography.bodySm },
    innerModalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    detailModal: {
        width: '85%',
        maxHeight: '80%',
        backgroundColor: colors.surfaceContainer,
        borderRadius: RADIUS.md,
        padding: 24,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
    },
    detailHeader: { alignItems: 'center', marginBottom: 20 },
    typeTag: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginBottom: 16 },
    typeTagText: { color: colors.textWhite, fontSize: 13, fontWeight: '800', letterSpacing: 0.5 },
    detailTitle: { ...typography.h2, textAlign: 'center', marginBottom: 8 },
    detailAmount: { fontSize: 32, fontWeight: '800', letterSpacing: -1 },
    detailBody: {},
    detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.divider },
    detailLabel: { ...typography.bodySm, color: colors.textMuted, flex: 1 },
    detailValue: { ...typography.body, fontWeight: '600', flex: 2, textAlign: 'right' },
});
