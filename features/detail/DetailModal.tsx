import React, { useMemo, useCallback, useState } from 'react';
import {
    View, Text, Modal, StyleSheet,
    TouchableWithoutFeedback,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { formatNumber } from '../../utils/format';
import { Ionicons } from '@expo/vector-icons';
import ModalBackdrop from '../../components/ui/ModalBackdrop';
import SegmentedControl from '../../components/ui/SegmentedControl';
import SortChips from '../../components/ui/SortChips';
import SheetHeader from '../../components/ui/SheetHeader';
import SheetHandle from '../../components/ui/SheetHandle';
import { useBottomSheetSwipe } from '../../components/ui/useBottomSheetSwipe';
import BottomSheetGestureWrapper from '../../components/ui/BottomSheetGestureWrapper';
import { TransformedRecord } from '../../types';
import { DetailRow, createDetailRowStyles } from './components/DetailRow';
import { DetailStatsView, createStatsStyles } from './components/DetailStatsView';

type SortKey = '日期' | '金額' | '主類別' | '商家';
type SortDir = 'asc' | 'desc';
type ViewMode = 'list' | 'stats';

const VIEW_MODE_OPTIONS: { value: ViewMode; label: string }[] = [
    { value: 'list', label: '列表' },
    { value: 'stats', label: '統計' },
];

const DETAIL_LIST_CONTENT = { paddingBottom: 40 } as const;

interface DetailModalProps {
    visible: boolean;
    title: string;
    records: TransformedRecord[];
    onClose: () => void;
    /** 覆寫預設「N 筆記錄」副標（例如健檢鑽取說明） */
    subtitle?: string;
}

// ─── Main Component ───
export default function DetailModal({ visible, title, records, onClose, subtitle }: DetailModalProps) {
    const { colors, typography, isDark } = useAppTheme();
    const insets = useSafeAreaInsets();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const rowStyles = useMemo(() => createDetailRowStyles(colors, typography), [colors, typography]);
    const statsStyles = useMemo(() => createStatsStyles(colors, typography), [colors, typography]);
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [sortKey, setSortKey] = useState<SortKey>('日期');
    const [sortDir, setSortDir] = useState<SortDir>('desc');
    const handleSortChange = useCallback((key: SortKey, direction: SortDir) => {
        setSortKey(key);
        setSortDir(direction);
    }, []);

    // FlashList 需要完整垂直滾動；僅允許從標題列下滑關閉
    const swipe = useBottomSheetSwipe(onClose, visible, { disableSheetSwipe: true });

    const sorted = useMemo(() => {
        const data = [...records];
        data.sort((a, b) => {
            let va: string | number;
            let vb: string | number;
            switch (sortKey) {
                case '日期': va = a['日期'] || ''; vb = b['日期'] || ''; break;
                case '金額': va = a['金額']; vb = b['金額']; break;
                case '主類別': va = a['主類別'] || ''; vb = b['主類別'] || ''; break;
                case '商家': va = a['商家'] || ''; vb = b['商家'] || ''; break;
                default: va = ''; vb = '';
            }
            if (va < vb) return sortDir === 'asc' ? -1 : 1;
            if (va > vb) return sortDir === 'asc' ? 1 : -1;
            return 0;
        });
        return data;
    }, [records, sortKey, sortDir]);

    const totalIncome = useMemo(() => sorted.filter(r => r['金額'] > 0).reduce((s, r) => s + r['金額'], 0), [sorted]);
    const totalExpense = useMemo(() => sorted.filter(r => r['金額'] < 0).reduce((s, r) => s + Math.abs(r['金額']), 0), [sorted]);
    const headerSubtitle = subtitle?.trim() || `${sorted.length} 筆記錄`;

    const renderItem = useCallback(({ item }: { item: TransformedRecord }) => (
        <DetailRow item={item} styles={rowStyles} />
    ), [rowStyles]);

    const keyExtractor = useCallback((item: TransformedRecord, index: number) => {
        if (item.id != null && String(item.id).length > 0) return String(item.id);
        return `${item['日期']}-${item['金額']}-${item['主類別']}-${index}`;
    }, []);

    return (
        <Modal visible={visible} animationType="none" transparent presentationStyle="overFullScreen">
            <ModalBackdrop colors={colors} isDark={isDark}>
                <TouchableWithoutFeedback onPress={onClose}>
                    <View style={styles.dismissArea} />
                </TouchableWithoutFeedback>
                <BottomSheetGestureWrapper
                    swipe={swipe}
                    style={[styles.container, { paddingBottom: insets.bottom + 16 }]}
                    header={(
                        <>
                            <SheetHandle />
                            <SheetHeader title={title} subtitle={headerSubtitle} onClose={onClose} />
                        </>
                    )}
                >

                    {/* Summary */}
                    <View style={styles.summaryRow}>
                        <View style={[styles.summaryItem, { backgroundColor: colors.greenLight, borderColor: colors.greenLight }]}>
                            <View style={styles.summaryBadgeHeader}>
                                <Ionicons name="arrow-up-circle-outline" size={16} color={colors.green} />
                                <Text style={[styles.summaryLabel, { color: colors.green }]}>收入</Text>
                            </View>
                            <Text style={[styles.summaryValue, { color: colors.green }]}>${formatNumber(totalIncome)}</Text>
                        </View>
                        <View style={[styles.summaryItem, { backgroundColor: colors.redLight, borderColor: colors.redLight }]}>
                            <View style={styles.summaryBadgeHeader}>
                                <Ionicons name="arrow-down-circle-outline" size={16} color={colors.red} />
                                <Text style={[styles.summaryLabel, { color: colors.red }]}>支出</Text>
                            </View>
                            <Text style={[styles.summaryValue, { color: colors.red }]}>${formatNumber(totalExpense)}</Text>
                        </View>
                    </View>

                    {/* View Mode Toggle */}
                    <View style={styles.modeRow}>
                        <SegmentedControl
                            options={VIEW_MODE_OPTIONS}
                            value={viewMode}
                            onChange={setViewMode}
                            accessibilityLabel="檢視模式"
                        />
                    </View>

                    {/* Content */}
                    {viewMode === 'list' ? (
                        <>
                            {/* Sort Chips */}
                            <View style={styles.sortRowWrapper}>
                                <SortChips
                                    options={[
                                        { key: '日期', label: '日期' },
                                        { key: '金額', label: '金額' },
                                        { key: '主類別', label: '類別' },
                                        { key: '商家', label: '商家' },
                                    ]}
                                    activeKey={sortKey}
                                    direction={sortDir}
                                    onChange={handleSortChange}
                                />
                            </View>

                            {/* Records List */}
                            <View style={{ flex: 1, minHeight: 120 }}>
                                <FlashList
                                    data={sorted}
                                    renderItem={renderItem}
                                    keyExtractor={keyExtractor}
                                    contentContainerStyle={DETAIL_LIST_CONTENT}
                                    onScroll={swipe.handleScroll}
                                    scrollEventThrottle={swipe.scrollEventThrottle}
                                    ListEmptyComponent={
                                        <View style={styles.emptyView}>
                                            <Text style={styles.emptyText}>無交易記錄</Text>
                                        </View>
                                    }
                                />
                            </View>
                        </>
                    ) : (
                        <DetailStatsView
                            records={records}
                            colors={colors}
                            statsStyles={statsStyles}
                            onScroll={swipe.handleScroll}
                        />
                    )}
                </BottomSheetGestureWrapper>
            </ModalBackdrop>
        </Modal>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) => StyleSheet.create({
    blurOverlay: { flex: 1, justifyContent: 'flex-end' },
    dismissArea: { flex: 1, width: '100%' },
    container: { backgroundColor: colors.surfaceContainer, borderTopLeftRadius: RADIUS.sheet, borderTopRightRadius: RADIUS.sheet, height: '90%', overflow: 'hidden' },

    // Summary
    summaryRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
    summaryItem: { flex: 1, padding: 14, ...withContinuousRadius(RADIUS.md), alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineVariant },
    summaryBadgeHeader: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    summaryLabel: { ...typography.caption, fontWeight: '700' },
    summaryValue: { fontSize: 20, fontWeight: '800', marginTop: 4, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
    // Mode Toggle
    modeRow: { paddingHorizontal: 16, paddingBottom: 12 },
    modeToggle: { flexDirection: 'row', backgroundColor: colors.surfaceVariant, borderRadius: RADIUS.full, padding: 4 },
    modeBtn: { flex: 1, paddingVertical: 10, minHeight: 40, borderRadius: RADIUS.full, alignItems: 'center', justifyContent: 'center' },
    modeBtnActive: { backgroundColor: colors.primaryContainer },
    modeBtnText: { ...typography.subtitle, color: colors.textMuted },
    modeBtnTextActive: { color: colors.onPrimaryContainer, fontWeight: '700' },
    // Sort
    sortRowWrapper: { paddingBottom: 12 },
    // Empty
    emptyView: { alignItems: 'center', paddingVertical: 60 },
    emptyText: { ...typography.bodySm },
});

