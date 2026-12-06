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
import { DetailModal } from '../detail';
import EmptyState from '../../components/ui/EmptyState';
import SortChips from '../../components/ui/SortChips';
import HeaderMenuButton from '../../components/layout/HeaderMenuButton';
import RecordListItem from './components/RecordListItem';
import RecordsListSectionHeader from './components/RecordsListSectionHeader';
import RecordsChromeHeader from './components/RecordsChromeHeader';
import RecordsNavHeaderTitle from './components/RecordsNavHeaderTitle';
import RecordsCalendarModal from './components/RecordsCalendarModal';
import {
    RecordsListRow,
    RecordsViewMode,
    recordsListRowKeyExtractor,
} from './components/recordListTypes';
import {
    buildRecordsDateRange,
    shiftRecordsDate,
    filterAndSortRecordsList,
    computeRecordsStats,
    buildRecordsSections,
    flattenRecordsSections,
    type RecordsSortKey,
    type RecordsSortDirection,
} from './recordsViewModel';

const RECORDS_SORT_OPTIONS: { key: RecordsSortKey; label: string }[] = [
    { key: '日期', label: '日期' },
    { key: '主類別', label: '類別' },
    { key: '金額', label: '金額' },
];

export default function RecordsScreen() {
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

    const [sortConfig, setSortConfig] = useState<{ key: RecordsSortKey; direction: RecordsSortDirection }>({ key: '日期', direction: 'desc' });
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

    const { rangeStart, rangeEnd, dateLabel } = useMemo(
        () => buildRecordsDateRange(viewMode, currentDate),
        [viewMode, currentDate],
    );

    const handleNav = useCallback((direction: -1 | 1) => {
        setCurrentDate(shiftRecordsDate(currentDate, viewMode, direction));
    }, [viewMode, currentDate]);

    const handleCalendarDateClick = useCallback((date: Date, _records: TransformedRecord[]) => {
        setCurrentDate(date);
        setViewMode('day');
        setShowCalendarModal(false);
    }, []);

    const filteredData = useMemo(
        () => filterAndSortRecordsList(allData, {
            searchFilters,
            rangeStart,
            rangeEnd,
            sortConfig,
        }),
        [allData, searchFilters, rangeStart, rangeEnd, sortConfig],
    );

    const stats = useMemo(() => computeRecordsStats(filteredData), [filteredData]);

    const sections = useMemo(
        () => buildRecordsSections(filteredData, sortConfig),
        [filteredData, sortConfig],
    );

    const listData = useMemo(() => flattenRecordsSections(sections), [sections]);

    const handleRecordPress = useCallback((item: TransformedRecord) => {
        setDetailTitle(item['商家'] || item['名稱'] || '記錄詳情');
        setSelectedRecord(item);
    }, []);

    const handleSortChange = useCallback((key: string, direction: RecordsSortDirection) => {
        setSortConfig({ key: key as RecordsSortKey, direction });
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