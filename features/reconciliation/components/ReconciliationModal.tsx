import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  StyleSheet, Modal, Pressable, Alert, InteractionManager, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import BottomSheetGestureWrapper from '../../../components/ui/BottomSheetGestureWrapper';
import { useBottomSheetSwipe } from '../../../hooks/useBottomSheetSwipe';
import { useFinanceRecords, useFinanceSettings } from '../../../context/FinanceContext';
import { RawRecord } from '../../../types';
import {
  initializeAccountData,
  filterAndSortRecords,
  updateAccountBalancesAndSnapshots,
} from '../../../services/ledger/aggregationService';
import {
  getLatestClosedPeriod,
  getStatementPeriod,
  shiftStatementPeriod,
  filterStatementGroupRecords,
  sortStatementRecords,
  computeGroupReconMetrics,
  resolveRecordCardName,
  StatementPeriod,
  ReconSortOrder,
  parsePeriodKey,
} from '../../../services/reconciliation/reconciliationService';
import {
  getSettingsForCard,
  getStatementGroupCards,
  getGroupStatementDay,
  applyStatementGroup,
  getStatementGroupNames,
} from '../../../services/reconciliation/creditCardSettingsService';
import ReconcileSwipeRow from './ReconcileSwipeRow';
import ReconFooterBar from './ReconFooterBar';
import CreditCardSettingsSheet from './CreditCardSettingsSheet';
import ReconciliationModalHeader from './ReconciliationModalHeader';
import ReconciliationRecordList from './ReconciliationRecordList';
import ReconciliationFilterMenu, { type ReconStatusFilter } from './ReconciliationFilterMenu';
import ReconciliationActionMenu from './ReconciliationActionMenu';

export type { ReconStatusFilter };

interface ReconciliationModalProps {
  visible: boolean;
  cardName: string;
  onClose: () => void;
  /** sheet：既有 bottom sheet；page：Stack 全頁。 */
  presentation?: 'sheet' | 'page';
}

const EMPTY_BALANCE = 0;

export default function ReconciliationModal({
  visible,
  cardName,
  onClose,
  presentation = 'sheet',
}: ReconciliationModalProps) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isPage = presentation === 'page';
  const styles = useMemo(() => createStyles(colors, isPage), [colors, isPage]);
  const swipe = useBottomSheetSwipe(onClose, visible, { disableSheetSwipe: true });
  const {
    records,
    recordIndex,
    updateRecords,
  } = useFinanceRecords();
  const {
    creditCardSettings,
    saveCreditCardSettings,
    personalAccounts,
    sharedAccounts,
    customMappings,
  } = useFinanceSettings();

  const knownCards = useMemo(
    () => [...personalAccounts, ...sharedAccounts],
    [personalAccounts, sharedAccounts]
  );
  const recordIndexRef = useRef(recordIndex);
  useEffect(() => {
    recordIndexRef.current = recordIndex;
  }, [recordIndex]);

  const cardSettings = useMemo(
    () => getSettingsForCard(creditCardSettings, cardName),
    [creditCardSettings, cardName]
  );
  const groupCards = useMemo(
    () => getStatementGroupCards(creditCardSettings, cardName, knownCards),
    [creditCardSettings, cardName, knownCards]
  );
  const availableGroups = useMemo(
    () => getStatementGroupNames(creditCardSettings),
    [creditCardSettings]
  );
  const groupName = cardSettings.statementGroup;
  const groupDay = useMemo(
    () => getGroupStatementDay(creditCardSettings, groupCards),
    [creditCardSettings, groupCards]
  );
  const statementDay = groupDay.statementDay;

  const [period, setPeriod] = useState<StatementPeriod>(() =>
    getLatestClosedPeriod(new Date(), statementDay)
  );
  const [sortOrder, setSortOrder] = useState<ReconSortOrder>('asc');
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [filterMenuVisible, setFilterMenuVisible] = useState(false);
  const [statusFilter, setStatusFilter] = useState<ReconStatusFilter>('all');
  const [cardFilter, setCardFilter] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [balanceByCard, setBalanceByCard] = useState<Record<string, number>>({});

  const recordsRef = useRef(records);
  useEffect(() => {
    recordsRef.current = records;
  }, [records]);

  const groupCardsKey = useMemo(() => groupCards.join(','), [groupCards]);

  useEffect(() => {
    if (!visible) return;
    setPeriod(getLatestClosedPeriod(new Date(), statementDay));
    setSortOrder('asc');
    setStatusFilter('all');
    setCardFilter(null);
    setKeyword('');
    setFilterMenuVisible(false);
    setMenuVisible(false);
  }, [visible, cardName, statementDay]);

  useEffect(() => {
    if (!visible) return;
    setPeriod(previous => {
      const parsed = parsePeriodKey(previous.periodKey);
      if (!parsed) return getLatestClosedPeriod(new Date(), statementDay);
      return getStatementPeriod(parsed.year, parsed.monthIndex, statementDay);
    });
  }, [statementDay, visible]);

  // 餘額計算較重：只在 Modal 打開或所屬卡片群組、自訂映射變更時計算一次。
  // 對帳狀態（isReconciled）變更不影響帳戶餘額，因此不依賴 records，避免每次對帳時重新跑全量歷史計算。
  // 各卡餘額分開快取，篩選單一卡片時再取對應餘額。
  useEffect(() => {
    if (!visible) {
      setBalanceByCard({});
      return;
    }
    let cancelled = false;
    const task = InteractionManager.runAfterInteractions(() => {
      const currentRecords = recordsRef.current;
      const today = new Date();
      today.setHours(23, 59, 59, 999);
      const { accountRunningBalances } = initializeAccountData(
        currentRecords,
        null,
        [],
        customMappings
      );
      const balanceCopy = { ...accountRunningBalances };
      const recordsUpToToday = filterAndSortRecords(currentRecords, null, today, recordIndexRef.current);
      updateAccountBalancesAndSnapshots(recordsUpToToday, balanceCopy);
      const next: Record<string, number> = {};
      groupCards.forEach(name => {
        next[name] = Math.round(balanceCopy[name] || EMPTY_BALANCE);
      });
      if (!cancelled) setBalanceByCard(next);
    });
    return () => {
      cancelled = true;
      task.cancel?.();
    };
  }, [visible, groupCardsKey, customMappings, recordIndex]);

  const statementRecords = useMemo(() => {
    const filtered = filterStatementGroupRecords(records, groupCards, period);
    return sortStatementRecords(filtered, sortOrder);
  }, [records, groupCards, period, sortOrder]);

  const filterCounts = useMemo(() => {
    let open = 0;
    let done = 0;
    const byCard: Record<string, number> = {};
    groupCards.forEach(name => { byCard[name] = 0; });

    statementRecords.forEach(record => {
      if (record.isReconciled) done += 1;
      else open += 1;
      const name = resolveRecordCardName(record, groupCards);
      if (name) byCard[name] = (byCard[name] || 0) + 1;
    });

    return {
      all: statementRecords.length,
      open,
      done,
      byCard,
    };
  }, [statementRecords, groupCards]);

  const displayRecords = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return statementRecords.filter(record => {
      if (statusFilter === 'open' && record.isReconciled) return false;
      if (statusFilter === 'done' && !record.isReconciled) return false;
      if (cardFilter) {
        const name = resolveRecordCardName(record, groupCards);
        if (name !== cardFilter) return false;
      }
      if (!q) return true;
      const haystack = [
        record['分類'],
        record['子分類'],
        record['商家(公司)'],
        record['備註'],
        record['付款(轉出)'],
        record['收款(轉入)'],
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [statementRecords, statusFilter, cardFilter, keyword, groupCards]);

  const periodMetrics = useMemo(
    () => computeGroupReconMetrics(statementRecords, groupCards),
    [statementRecords, groupCards]
  );
  // 底部「對帳金額」跟著列表篩選（狀態／卡片／關鍵字）變動。
  const displayReconciledAmount = useMemo(
    () => computeGroupReconMetrics(displayRecords, groupCards).reconciledAmount,
    [displayRecords, groupCards]
  );
  const hasStarted = periodMetrics.reconciledCount > 0;

  const currentBalance = useMemo(() => {
    const cards = cardFilter ? [cardFilter] : groupCards;
    return cards.reduce((sum, name) => sum + (balanceByCard[name] || EMPTY_BALANCE), 0);
  }, [cardFilter, groupCards, balanceByCard]);
  const balanceCardCount = cardFilter ? 1 : groupCards.length;

  const shiftPeriod = useCallback((delta: number) => {
    setPeriod(previous => shiftStatementPeriod(previous, delta));
  }, []);

  const persistReconcile = useCallback((id: string, value: boolean) => {
    updateRecords([{ id, patch: { isReconciled: value } }]);
  }, [updateRecords]);

  const confirmReconcile = useCallback((id: string) => {
    persistReconcile(id, true);
  }, [persistReconcile]);

  const cancelReconcile = useCallback((id: string) => {
    persistReconcile(id, false);
  }, [persistReconcile]);

  const shouldReconcileAll = periodMetrics.reconciledCount === 0;

  const toggleAllReconcile = useCallback(() => {
    const nextValue = periodMetrics.reconciledCount === 0;
    const updates = statementRecords
      .filter(record => !!record.isReconciled !== nextValue && record.id)
      .map(record => ({
        id: String(record.id),
        patch: { isReconciled: nextValue },
      }));
    if (!updates.length) {
      Alert.alert('提示', '本期沒有可對帳的記錄。');
      return;
    }
    updateRecords(updates);
  }, [periodMetrics.reconciledCount, statementRecords, updateRecords]);

  const renderItem = useCallback(({ item }: { item: RawRecord }) => (
    <ReconcileSwipeRow
      record={item}
      cardNames={groupCards}
      onConfirm={confirmReconcile}
      onCancel={cancelReconcile}
    />
  ), [cancelReconcile, confirmReconcile, groupCards]);

  const filterLabel = useMemo(() => {
    if (cardFilter) return cardFilter;
    if (statusFilter === 'open') return '未完成';
    if (statusFilter === 'done') return '已完成';
    return '全部';
  }, [cardFilter, statusFilter]);

  const filterActive = statusFilter !== 'all' || !!cardFilter;

  const applyStatusFilter = useCallback((next: ReconStatusFilter) => {
    setStatusFilter(next);
    setCardFilter(null);
    setFilterMenuVisible(false);
  }, []);

  const applyCardFilter = useCallback((name: string) => {
    setCardFilter(name);
    setStatusFilter('all');
    setFilterMenuVisible(false);
  }, []);

  const toggleSortOrder = useCallback(() => {
    setSortOrder(value => (value === 'asc' ? 'desc' : 'asc'));
  }, []);

  const cycleSummary = groupCards.length > 1
    ? `${groupCards.length} 張卡 · 每月 ${statementDay} 日結帳`
    : `每月 ${statementDay} 日結帳`;

  const emptyMessage = useMemo(() => {
    if (statementRecords.length === 0) return '本期無待對帳交易';
    if (statusFilter === 'open') return '沒有未對帳交易';
    if (statusFilter === 'done') return '沒有已對帳交易';
    if (cardFilter || keyword.trim()) return '沒有符合條件的交易';
    return '本期無待對帳交易';
  }, [statementRecords.length, statusFilter, cardFilter, keyword]);

  const overlays = (
    <>
      <CreditCardSettingsSheet
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        cardName={cardName}
        initial={cardSettings}
        availableGroups={availableGroups}
        groupMemberCount={groupCards.length}
        onSave={settings => {
          if (settings.statementGroup && groupCards.length > 1) {
            saveCreditCardSettings(applyStatementGroup(
              creditCardSettings,
              groupCards,
              settings.statementGroup,
              settings.statementDay,
              cardSettings.statementGroup
            ));
          } else {
            saveCreditCardSettings({
              ...creditCardSettings,
              [cardName]: settings,
            });
          }
        }}
      />

      <ReconciliationFilterMenu
        visible={filterMenuVisible}
        onClose={() => setFilterMenuVisible(false)}
        menuTopOffset={insets.top + 168}
        filterCounts={filterCounts}
        groupCards={groupCards}
        statusFilter={statusFilter}
        cardFilter={cardFilter}
        onApplyStatusFilter={applyStatusFilter}
        onApplyCardFilter={applyCardFilter}
      />

      <ReconciliationActionMenu
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        bottomInset={insets.bottom}
        sortOrder={sortOrder}
        shouldReconcileAll={shouldReconcileAll}
        onToggleSort={toggleSortOrder}
        onToggleAllReconcile={toggleAllReconcile}
        onOpenSettings={() => setSettingsVisible(true)}
      />
    </>
  );

  const sheet = (
    <BottomSheetGestureWrapper
      swipe={swipe}
      style={[styles.container, { paddingBottom: insets.bottom, paddingTop: isPage ? insets.top : 0 }]}
      header={(
        <ReconciliationModalHeader
          groupName={groupName}
          cardName={cardName}
          cycleSummary={cycleSummary}
          groupCards={groupCards}
          groupDay={groupDay}
          period={period}
          keyword={keyword}
          onKeywordChange={setKeyword}
          filterLabel={filterLabel}
          filterActive={filterActive}
          filterMenuVisible={filterMenuVisible}
          onOpenFilterMenu={() => setFilterMenuVisible(true)}
          onOpenMenu={() => setMenuVisible(true)}
          onClose={onClose}
          onOpenSettings={() => setSettingsVisible(true)}
          onShiftPeriod={shiftPeriod}
        />
      )}
    >
      <ReconciliationRecordList
        records={displayRecords}
        renderItem={renderItem}
        emptyMessage={emptyMessage}
        onScroll={swipe.handleScroll}
        scrollEventThrottle={swipe.scrollEventThrottle}
      />

      <ReconFooterBar
        metrics={periodMetrics}
        hasStarted={hasStarted}
        currentBalance={currentBalance}
        cardCount={balanceCardCount}
        filteredCount={displayRecords.length}
        displayReconciledAmount={displayReconciledAmount}
      />
    </BottomSheetGestureWrapper>
  );

  if (isPage) {
    return (
      <View style={[styles.pageRoot, { backgroundColor: colors.surface }]}>
        {sheet}
        {overlays}
      </View>
    );
  }

  return (
    <Modal
      visible={visible}
      animationType="none"
      transparent
      presentationStyle="overFullScreen"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <ModalBackdrop colors={colors} isDark={isDark}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="關閉對帳模式" />
        {sheet}
        {overlays}
      </ModalBackdrop>
    </Modal>
  );
}

const createStyles = (
  colors: ReturnType<typeof useAppTheme>['colors'],
  isPage = false,
) => StyleSheet.create({
  pageRoot: { flex: 1 },
  dismissArea: {
    flex: 1,
    width: '100%',
  },
  container: {
    height: isPage ? '100%' : '92%',
    flex: isPage ? 1 : undefined,
    backgroundColor: colors.surface,
    ...(isPage ? {} : withContinuousRadius(RADIUS.sheet)),
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    overflow: 'hidden',
    borderWidth: isPage ? 0 : StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    borderBottomWidth: 0,
  },
});