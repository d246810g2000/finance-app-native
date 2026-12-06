import React, { useState, useMemo, useCallback, useLayoutEffect } from 'react';
import { View, StyleSheet, RefreshControl } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { useNavigation, useIsFocused } from 'expo-router/react-navigation';
import { useFinanceRecords } from '../../context/FinanceContext';
import { useFinanceUI } from '../../context/FinanceUIContext';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { useRefreshableRecords } from '../../hooks/useRefreshableRecords';
import { TransformedRecord } from '../../types';
import { AppColors } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { zeroPadDate, parseFormattedDate, getStartOfWeek } from '../../utils/dateUtils';
import DetailModal from '../../components/DetailModal';
import EmptyState from '../../components/ui/EmptyState';
import SortChips from '../../components/ui/SortChips';
import HeaderMenuButton from '../../components/layout/HeaderMenuButton';
import RecordListItem from '../../components/records/RecordListItem';
import RecordsListSectionHeader from '../../components/records/RecordsListSectionHeader';
import RecordsChromeHeader from '../../components/records/RecordsChromeHeader';
import RecordsNavHeaderTitle from '../../components/records/RecordsNavHeaderTitle';
import RecordsCalendarModal from '../../components/records/RecordsCalendarModal';
import {
    RecordsListRow,
    RecordsViewMode,
    recordsListRowKeyExtractor,
} from '../../components/records/recordListTypes';

type SortKey = '日期' | '主類別' | '金額';
type SortDirection = 'asc' | 'desc';

const RECORDS_SORT_OPTIONS: { key: SortKey; label: string }[] = [
    { key: '日期', label: '日期' },
    { key: '主類別', label: '類別' },
    { key: '金額', label: '金額' },
];

export default function CalendarScreen() {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { refreshing, onRefresh } = useRefreshableRecords();
    const { records, transformedRecords } = useFinanceRecords();
    const { searchFilters, setSearchFilters, setSearchModalVisible, setMenuVisible } = useFinanceUI();
    const isFocused = useIsFocused();

    const [viewMode, setViewMode] = useState<RecordsViewMode>('day');
    const [currentDate, setCurrentDate] = useState(new Date());
    const [showModePicker, setShowModePicker] = useState(false);
    const [showCalendarModal, setShowCalendarModal] = useState(false);

    const [sortConfig, setSortConfig] = useState<{ key: SortKey; direction: SortDirection }>({ key: '日期', direction: 'desc' });
    const [selectedRecord, setSelectedRecord] = useState<TransformedRecord | null>(null);
    const [detailTitle, setDetailTitle] = useState('記錄詳情');
    const navigation = useNavigation();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: () => (
                <RecordsNavHeaderTitle
                    inSearchMode={!!searchFilters}
                    viewMode={viewMode}
                    onPress={() => {
                        if (searchFilters) return;
                        setShowModePicker(!showModePicker);
                    }}
                />
            ),
            headerLeft: () => (
                <HeaderMenuButton
                    icon={searchFilters ? 'back' : 'menu'}
                    onPress={() => {
                        if (searchFilters) {
                            setSearchFilters(null);
                            setSearchModalVisible(true);
                        } else {
                            setMenuVisible(true);
                        }
                    }}
                    accessibilityLabel={searchFilters ? '返回搜尋' : '開啟選單'}
                />
            ),
        });
    }, [navigation, viewMode, showModePicker, searchFilters, setSearchFilters, setSearchModalVisible, setMenuVisible]);

    const allData = useFocusedMemo(isFocused, () => transformedRecords, [transformedRecords]);

    const { rangeStart, rangeEnd, dateLabel } = useMemo(() => {
        const y = currentDate.getFullYear();
        const m = currentDate.getMonth();
        const d = currentDate.getDate();
        let start: Date, end: Date, label = '';

        switch (viewMode) {
            case 'day':
                start = new Date(y, m, d);
                end = new Date(y, m, d);
                const weekDay = ['日', '一', '二', '三', '四', '五', '六'][currentDate.getDay()];
                label = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')} (${weekDay})`;
                break;
            case 'week':
                start = getStartOfWeek(currentDate);
                start.setHours(0, 0, 0, 0);

                end = new Date(start);
                end.setDate(start.getDate() + 6);
                end.setHours(23, 59, 59, 999);

                label = `${start.getMonth() + 1}/${start.getDate()} - ${end.getMonth() + 1}/${end.getDate()}`;
                break;
            case 'month':
                start = new Date(y, m, 1);
                end = new Date(y, m + 1, 0);
                label = `${y}年 ${m + 1}月`;
                break;
            case 'year':
                start = new Date(y, 0, 1);
                end = new Date(y, 11, 31);
                label = `${y}年`;
                break;
        }
        return { rangeStart: start, rangeEnd: end, dateLabel: label };
    }, [viewMode, currentDate]);

    const handleNav = useCallback((direction: -1 | 1) => {
        const d = new Date(currentDate);
        switch (viewMode) {
            case 'day': d.setDate(d.getDate() + direction); break;
            case 'week': d.setDate(d.getDate() + (direction * 7)); break;
            case 'month': d.setMonth(d.getMonth() + direction); break;
            case 'year': d.setFullYear(d.getFullYear() + direction); break;
        }
        setCurrentDate(d);
    }, [viewMode, currentDate]);

    const handleCalendarDateClick = useCallback((date: Date, _records: TransformedRecord[]) => {
        setCurrentDate(date);
        setViewMode('day');
        setShowCalendarModal(false);
    }, []);

    const filteredData = useMemo(() => {
        let data = [...allData];

        if (searchFilters) {
            if (searchFilters.keyword) {
                const k = searchFilters.keyword.toLowerCase();
                data = data.filter(item =>
                    (item['商家'] && item['商家'].toLowerCase().includes(k)) ||
                    (item['描述'] && item['描述'].toLowerCase().includes(k)) ||
                    (item['主類別'] && item['主類別'].toLowerCase().includes(k)) ||
                    (item['子類別'] && item['子類別'].toLowerCase().includes(k))
                );
            }
            if (searchFilters.category) data = data.filter(item => item['主類別'] === searchFilters.category);
            if (searchFilters.account) data = data.filter(item => item['帳戶'] === searchFilters.account);
            if (searchFilters.project) data = data.filter(item => item['專案'] === searchFilters.project);
            if (searchFilters.startDate) {
                const s = new Date(searchFilters.startDate); s.setHours(0, 0, 0, 0);
                data = data.filter(item => parseFormattedDate(item['日期']).getTime() >= s.getTime());
            }
            if (searchFilters.endDate) {
                const e = new Date(searchFilters.endDate); e.setHours(23, 59, 59, 999);
                data = data.filter(item => parseFormattedDate(item['日期']).getTime() <= e.getTime());
            }
            if (searchFilters.minAmount !== null) {
                data = data.filter(item => Math.abs(item['金額']) >= searchFilters.minAmount!);
            }
            if (searchFilters.maxAmount !== null) {
                data = data.filter(item => Math.abs(item['金額']) <= searchFilters.maxAmount!);
            }
        } else {
            const s = new Date(rangeStart); s.setHours(0, 0, 0, 0);
            const e = new Date(rangeEnd); e.setHours(23, 59, 59, 999);

            data = data.filter(item => {
                const d = parseFormattedDate(item['日期']);
                if (isNaN(d.getTime())) return false;
                const ts = d.getTime();
                return ts >= s.getTime() && ts <= e.getTime();
            });
        }

        data.sort((a, b) => {
            let aValue: any = a[sortConfig.key]; let bValue: any = b[sortConfig.key];
            if (sortConfig.key === '金額') { aValue = Number(aValue); bValue = Number(bValue); }
            else if (sortConfig.key === '日期') {
                aValue = zeroPadDate(aValue);
                bValue = zeroPadDate(bValue);
            }
            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });

        return data;
    }, [allData, searchFilters, rangeStart, rangeEnd, sortConfig]);

    const stats = useMemo(() => {
        let income = 0;
        let expense = 0;
        filteredData.forEach(r => {
            const amt = Math.abs(r['金額']);
            if (r['記錄類型'] === '收入') income += amt;
            if (r['記錄類型'] === '支出') expense += amt;
        });
        return { income, expense, balance: income - expense };
    }, [filteredData]);

    const sections = useMemo(() => {
        const mergedData: TransformedRecord[] = [];
        const transferOutMap = new Map<string, TransformedRecord>();
        const transferInMap = new Map<string, TransformedRecord>();
        const processedTransferBaseIds = new Set<string>();

        filteredData.forEach(item => {
            const id = item.id || '';
            if (id.endsWith('-out') && item['記錄類型'] === '轉出') {
                transferOutMap.set(id.replace(/-out$/, ''), item);
            } else if (id.endsWith('-in') && item['記錄類型'] === '轉入') {
                transferInMap.set(id.replace(/-in$/, ''), item);
            } else {
                mergedData.push(item);
            }
        });

        transferOutMap.forEach((outRecord, baseId) => {
            const inRecord = transferInMap.get(baseId);
            if (inRecord) {
                const merged: TransformedRecord = {
                    ...outRecord,
                    id: baseId,
                    '記錄類型': '轉帳' as any,
                    '主類別': '轉帳',
                    '金額': Math.abs(outRecord['金額']),
                    '帳戶': outRecord['帳戶'],
                    '描述': inRecord['帳戶'],
                };
                mergedData.push(merged);
                processedTransferBaseIds.add(baseId);
            } else {
                mergedData.push(outRecord);
            }
        });

        transferInMap.forEach((inRecord, baseId) => {
            if (!processedTransferBaseIds.has(baseId)) {
                mergedData.push(inRecord);
            }
        });

        if (sortConfig.key !== '日期') {
            return [{ title: '', data: mergedData }];
        }

        const groups: { [key: string]: TransformedRecord[] } = {};
        mergedData.forEach(item => {
            const dateStr = item['日期'] || '未知';
            if (!groups[dateStr]) groups[dateStr] = [];
            groups[dateStr].push(item);
        });

        const sortedKeys = Object.keys(groups).sort((a, b) =>
            sortConfig.direction === 'desc' ? b.localeCompare(a) : a.localeCompare(b)
        );

        return sortedKeys.map(key => ({
            title: key,
            data: groups[key]
        }));
    }, [filteredData, sortConfig.key, sortConfig.direction]);

    const listData = useMemo(() => {
        const rows: RecordsListRow[] = [];
        sections.forEach(section => {
            if (section.title) {
                rows.push({ kind: 'header', key: `h-${section.title}`, title: section.title });
            }
            section.data.forEach((item, i) => {
                rows.push({ kind: 'record', key: item.id || `r-${section.title}-${i}`, item });
            });
        });
        return rows;
    }, [sections]);

    const handleRecordPress = useCallback((item: TransformedRecord) => {
        setDetailTitle(item['商家'] || item['名稱'] || '記錄詳情');
        setSelectedRecord(item);
    }, []);

    const handleSortChange = useCallback((key: string, direction: SortDirection) => {
        setSortConfig({ key: key as SortKey, direction });
    }, []);

    const recordsGetItemType = useCallback((row: RecordsListRow) => row.kind, []);

    const refreshControl = useMemo(
        () => (
            <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={colors.primary}
                colors={[colors.primary]}
            />
        ),
        [refreshing, onRefresh, colors.primary],
    );

    const listEmpty = useMemo(
        () => (
            <EmptyState
                icon="receipt-outline"
                title="尚無記錄"
                description={searchFilters ? '試著調整搜尋條件' : '切換日期範圍或到「資料管理」匯入 CSV'}
            />
        ),
        [searchFilters],
    );

    const renderFlashItem = useCallback(({ item: row }: { item: RecordsListRow }) => {
        if (row.kind === 'header') {
            return <RecordsListSectionHeader title={row.title} />;
        }
        return (
            <RecordListItem
                item={row.item}
                onPress={handleRecordPress}
            />
        );
    }, [handleRecordPress]);

    return (
        <View style={styles.container}>
            <RecordsChromeHeader
                searchFilters={searchFilters}
                dateLabel={dateLabel}
                balance={stats.balance}
                onNavPrev={() => handleNav(-1)}
                onNavNext={() => handleNav(1)}
                onCalendarPress={() => setShowCalendarModal(true)}
                onClearSearch={() => setSearchFilters(null)}
                filteredCount={filteredData.length}
                showModePicker={showModePicker}
                onCloseModePicker={() => setShowModePicker(false)}
                viewMode={viewMode}
                onViewModeChange={setViewMode}
            />

            {!searchFilters && (
                <SortChips
                    variant="bar"
                    options={RECORDS_SORT_OPTIONS}
                    activeKey={sortConfig.key}
                    direction={sortConfig.direction}
                    onChange={handleSortChange}
                />
            )}

            <FlashList
                style={styles.list}
                data={listData}
                renderItem={renderFlashItem}
                keyExtractor={recordsListRowKeyExtractor}
                getItemType={recordsGetItemType}
                refreshControl={refreshControl}
                contentContainerStyle={styles.listContent}
                ListEmptyComponent={listEmpty}
                drawDistance={280}
            />

            {showCalendarModal ? (
                <RecordsCalendarModal
                    visible
                    records={records}
                    currentDate={currentDate}
                    onClose={() => setShowCalendarModal(false)}
                    onDateClick={handleCalendarDateClick}
                />
            ) : null}

            {selectedRecord ? (
                <DetailModal
                    visible
                    title={detailTitle}
                    records={[selectedRecord]}
                    onClose={() => setSelectedRecord(null)}
                />
            ) : null}
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.surface },
    list: { flex: 1 },
    listContent: { paddingHorizontal: 16, paddingBottom: 24 },
});