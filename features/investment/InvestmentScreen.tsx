import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  formatDate,
  formatMoney,
  formatShortDateRange,
  formatSyncLabel,
  pnlColor,
} from './investmentFormat';
import { formatDecimal } from '../../utils/format';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import { useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFinanceRecords } from '../../context/FinanceContext';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import { useDateRange } from '../../hooks/useDateRange';
import { useIdleReady } from '../../hooks/useIdleReady';
import { useAppTheme } from '../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import { RangePageHeader } from '../../components/layout/PageDateHeader';
import SectionHeader from '../../components/ui/SectionHeader';
import { type AccountScope } from '../../components/ui/AccountScopeSegmented';
import InvestmentOwnershipFilter from './components/InvestmentOwnershipFilter';
import InvestmentSummaryCard from './components/InvestmentSummaryCard';
import InvestmentDataStatusSection from './components/InvestmentDataStatusSection';
import InvestmentSyncErrorBanner from './components/InvestmentSyncErrorBanner';
import IssueCard, { IssuesAllClearCard } from './components/IssueCard';
import QualityIssueCard, { QualityIssuesAllClearCard } from './components/QualityIssueCard';
import EmptyState from '../../components/ui/EmptyState';
import CompactSummaryBar from '../../components/ui/CompactSummaryBar';
import InvestmentDetailSheet, {
  InvestmentSheetContent,
} from './components/InvestmentDetailSheet';
import InvestmentDrillHeader from './components/InvestmentDrillHeader';
import HoldingsPickGrid from './components/HoldingsPickGrid';
import PositionDetailPanel, {
  buildPositionDetailFromHolding,
} from './components/PositionDetailPanel';
import RealizedTradesTable from './components/RealizedTradesTable';
import StockTradesTable from './components/StockTradesTable';
import InvestmentTimelineSection from './components/InvestmentTimelineSection';
import InvestmentPnlSection from './components/InvestmentPnlSection';
import HuiQianSection from './components/HuiQianSection';
import { roundStockPrincipal } from '../../services/investment/stockTradeService';
import { hasHuiQianData as recordsHaveHuiQian } from '../../services/investment/huiQianService';
import {
  createDefaultInvestmentDateRange,
} from '../../services/investment/investmentFilters';
import {
  loadStockPriceCache,
  StockPriceCache,
  syncStockPrices,
} from '../../services/investment/stockPriceService';
import {
  loadStockInfoCache,
  StockInfoCache,
  syncStockInfo,
} from '../../services/investment/stockInfoService';
import {
  buildInvestmentScreenData,
  collectInvestmentSymbols,
  getEarliestInvestmentDate,
} from './investmentViewModel';
import type { InvestmentPnlRow } from './investmentPnlViewModel';
type DetailPanel = 'holdings' | 'realized' | 'trades' | 'issues' | 'quality';

const DETAIL_TITLES: Record<DetailPanel, string> = {
  holdings: '未實現持股',
  realized: '已實現損益',
  trades: '交易紀錄',
  issues: '資料問題',
  quality: '配對問題',
};

export default function InvestmentScreen() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { records, ledgerEpoch } = useFinanceRecords();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { account: accountParam } = useLocalSearchParams<{ account?: string }>();

  const [ownership, setOwnership] = useState<AccountScope>('all');
  const [accountFilter, setAccountFilter] = useState<string | null>(null);
  const [detailPanel, setDetailPanel] = useState<DetailPanel | null>(null);
  const [selectedHolding, setSelectedHolding] = useState<InvestmentPnlRow | null>(null);
  const [priceCache, setPriceCache] = useState<StockPriceCache | null>(null);
  const [infoCache, setInfoCache] = useState<StockInfoCache | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncErrors, setSyncErrors] = useState<string[]>([]);
  const [sheetContent, setSheetContent] = useState<InvestmentSheetContent | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const syncedEpochRef = useRef<number | null>(null);
  const defaultRange = useMemo(() => createDefaultInvestmentDateRange(), []);
  const { startDate, endDate, handleDateChange } = useDateRange(defaultRange.startDate, defaultRange.endDate);

  useEffect(() => {
    setAccountFilter(typeof accountParam === 'string' && accountParam.length > 0 ? accountParam : null);
  }, [accountParam]);

  const openSheet = useCallback((content: InvestmentSheetContent) => {
    setSheetContent(content);
    setSheetVisible(true);
  }, []);

  const closeSheet = useCallback(() => {
    setSheetVisible(false);
    setSheetContent(null);
  }, []);

  const {
    assetTimeline,
    currentHoldings,
    filteredIssues,
    filteredTrades,
    hasStockData: computedHasStockData,
    insights,
    integrity,
    portfolio,
    qualityIssues,
    quoteFreshness,
    stalePositions,
    periodReturn,
    unmatchedFees,
    rangeFilteredTrades,
    rangeRealizedTrades,
    periodRealizedPnl,
    pnl,
    stockData,
  } = useFocusedMemo(isFocused, () => buildInvestmentScreenData({
    records,
    ownership,
    account: accountFilter,
    infoCache,
    priceCache,
    startDate,
    endDate,
  }), [ledgerEpoch, ownership, accountFilter, infoCache, priceCache, startDate, endDate]);

  const chartsReady = useIdleReady(isFocused);

  useEffect(() => {
    if (detailPanel !== 'holdings') {
      setSelectedHolding(null);
    }
  }, [detailPanel]);

  const selectedHoldingDetail = useMemo(() => {
    if (!selectedHolding) return null;
    return buildPositionDetailFromHolding(
      selectedHolding,
      portfolio.positions,
      filteredTrades,
      portfolio.realizedTrades,
    );
  }, [filteredTrades, portfolio.positions, portfolio.realizedTrades, selectedHolding]);

  const loadPrices = useCallback(async (force = false) => {
    setSyncing(true);
    try {
      const infoResult = await syncStockInfo({ force });
      setInfoCache(infoResult.cache);

      const nextSymbols = collectInvestmentSymbols({
        records,
        ownership,
        byName: infoResult.cache.byName,
      });

      if (nextSymbols.length === 0) {
        setSyncErrors(infoResult.errors);
        return;
      }

      const result = await syncStockPrices(nextSymbols, {
        force,
        earliestDate: getEarliestInvestmentDate({ records, ownership }) || undefined,
      });
      setPriceCache(result.cache);
      setSyncErrors([...infoResult.errors, ...result.errors]);
    } catch (error: unknown) {
      setSyncErrors([error instanceof Error ? error.message : '價格同步失敗']);
      setInfoCache(await loadStockInfoCache());
      setPriceCache(await loadStockPriceCache());
    } finally {
      setSyncing(false);
    }
  }, [ownership, records]);

  useEffect(() => {
    let mounted = true;
    Promise.all([loadStockPriceCache(), loadStockInfoCache()]).then(([prices, info]) => {
      if (!mounted) return;
      setPriceCache(prev => prev || prices);
      setInfoCache(prev => prev || info);
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Retry on every focus / ledger change: `getSymbolsNeedingSync` skips symbols
  // that already succeeded today, so this only refetches missing or failed ones.
  useEffect(() => {
    if (!isFocused) {
      syncedEpochRef.current = null;
      return;
    }
    if (syncedEpochRef.current === ledgerEpoch) return;
    syncedEpochRef.current = ledgerEpoch;
    loadPrices(false);
  }, [isFocused, ledgerEpoch, loadPrices]);

  const lastSyncLabel = priceCache?.syncedAt
    ? formatSyncLabel(priceCache.syncedAt)
    : '尚未同步';
  const quoteDateLabel = insights.movers.length > 0 && insights.dayValuedAt
    ? (insights.dayValuedFrom && insights.dayValuedFrom !== insights.dayValuedAt
      ? `${formatDate(insights.dayValuedFrom)}–${formatDate(insights.dayValuedAt)}`
      : formatDate(insights.dayValuedAt))
    : undefined;
  const hasStockData = computedHasStockData;
  const hasHuiQianData = useMemo(() => recordsHaveHuiQian(records), [records]);

  const openDetail = useCallback((panel: DetailPanel) => setDetailPanel(panel), []);
  const openHoldingsDetail = useCallback(() => openDetail('holdings'), [openDetail]);
  const openRealizedDetail = useCallback(() => openDetail('realized'), [openDetail]);
  const openTradesDetail = useCallback(() => openDetail('trades'), [openDetail]);
  const openIssuesDetail = useCallback(() => openDetail('issues'), [openDetail]);
  const openQualityIssuesDetail = useCallback(() => openDetail('quality'), [openDetail]);
  const clearAccountFilter = useCallback(() => setAccountFilter(null), []);
  const handleForcePriceSync = useCallback(() => {
    void loadPrices(true);
  }, [loadPrices]);
  const openMissingPricesSheet = useCallback(() => {
    openSheet({
      kind: 'missingPrices',
      title: '缺收盤價持股',
      items: insights.missingPrices,
    });
  }, [insights.missingPrices, openSheet]);
  const openStalePricesSheet = useCallback(() => {
    openSheet({
      kind: 'missingPrices',
      title: '報價過期持股',
      items: stalePositions,
      statusLabel: '報價過期',
    });
  }, [openSheet, stalePositions]);
  const openSyncErrorsSheet = useCallback(() => {
    const messages = syncErrors.length > 0
      ? syncErrors
      : quoteFreshness.failures.map(failure => `${failure.symbol}: ${failure.message}`);
    openSheet({
      kind: 'syncErrors',
      title: '同步失敗',
      errors: messages,
    });
  }, [openSheet, quoteFreshness.failures, syncErrors]);
  const openUnmatchedFeesSheet = useCallback(() => {
    openSheet({
      kind: 'unmatchedFees',
      title: '未配對手續費',
      fees: unmatchedFees,
    });
  }, [openSheet, unmatchedFees]);
  const openIntegritySheet = useCallback(() => {
    openSheet({
      kind: 'integrity',
      title: '資料完整性中心',
      items: integrity.items,
    });
  }, [integrity.items, openSheet]);
  const syncFailureCount = Math.max(syncErrors.length, quoteFreshness.failed);
  const closeDetail = useCallback(() => {
    setSelectedHolding(null);
    setDetailPanel(null);
  }, []);
  const handleDrillBack = useCallback(() => {
    if (detailPanel === 'holdings' && selectedHolding) {
      setSelectedHolding(null);
      return;
    }
    closeDetail();
  }, [closeDetail, detailPanel, selectedHolding]);

  const summarySplits = useMemo(
    () => pnl.splits.filter(split => split.value > 0),
    [pnl.splits],
  );

  const periodRealizedCost = useMemo(
    () => rangeRealizedTrades.reduce(
      (sum, trade) => sum + (trade.matchedCost
        ?? roundStockPrincipal(Math.max(0, trade.costPrice), trade.shares)),
      0,
    ),
    [rangeRealizedTrades],
  );
  const periodRealizedPercent = periodRealizedCost > 0
    ? (periodRealizedPnl / periodRealizedCost) * 100
    : undefined;

  const scrollContentStyle = useMemo(
    () => [styles.scrollContent, { paddingBottom: Math.max(72, insets.bottom + 88) }],
    [insets.bottom, styles.scrollContent],
  );
  const drillScrollContentStyle = useMemo(
    () => [styles.drillScrollContent, { paddingBottom: Math.max(72, insets.bottom + 88) }],
    [insets.bottom, styles.drillScrollContent],
  );

  if (!hasStockData && !hasHuiQianData) {
    return (
      <View style={styles.container}>
        <InvestmentOwnershipFilter
          lastSyncLabel={lastSyncLabel}
          hasStockData={hasStockData}
          syncing={syncing}
          onSyncPress={handleForcePriceSync}
          ownership={ownership}
          onOwnershipChange={setOwnership}
          accountFilter={accountFilter}
          onClearAccountFilter={clearAccountFilter}
        />
        <EmptyState
          icon="trending-up-outline"
          title="尚無股票交易資料"
          description="在 AndroMoney 的證券帳戶轉帳備註中加入買賣資訊後，這裡會自動建立持股。"
        />
      </View>
    );
  }

  const rangeBuyAmount = rangeFilteredTrades
    .filter(trade => trade.side === 'buy')
    .reduce((sum, trade) => sum + trade.amount, 0);
  const rangeSellAmount = rangeFilteredTrades
    .filter(trade => trade.side === 'sell')
    .reduce((sum, trade) => sum + trade.amount, 0);
  const rangeBuyCount = rangeFilteredTrades
    .filter(trade => trade.side === 'buy' && !trade.corporateAction).length;
  const rangeSellCount = rangeFilteredTrades.filter(trade => trade.side === 'sell').length;
  const rangeCorporateActionCount = rangeFilteredTrades.filter(trade => trade.corporateAction).length;
  const chromeSubLabel = detailPanel
    ? (detailPanel === 'holdings'
      ? `${pnl.rows.length} 檔 · 市值 ${formatMoney(pnl.summary.totalValuation)}`
      : formatShortDateRange(startDate, endDate))
    : `總市值 ${formatMoney(pnl.summary.totalValuation)} · ${portfolio.positions.length} 檔`;
  const detailTrailing = detailPanel === 'holdings'
    ? (selectedHolding
      ? `${formatDecimal(selectedHolding.shares)} 股`
      : `${pnl.rows.length} 檔`)
    : detailPanel === 'realized'
      ? `${rangeRealizedTrades.length} 筆`
      : detailPanel === 'trades'
        ? `${rangeFilteredTrades.length} 筆`
        : detailPanel === 'issues'
          ? `${filteredIssues.length} 筆`
          : detailPanel === 'quality'
            ? `${qualityIssues.length} 筆`
            : undefined;

  return (
    <View style={styles.container}>
      <RangePageHeader
        startDate={startDate}
        endDate={endDate}
        onDateChange={handleDateChange}
        subLabel={chromeSubLabel}
      />

      <InvestmentOwnershipFilter
        lastSyncLabel={lastSyncLabel}
        hasStockData={hasStockData}
        syncing={syncing}
        onSyncPress={handleForcePriceSync}
        ownership={ownership}
        onOwnershipChange={setOwnership}
        accountFilter={accountFilter}
        onClearAccountFilter={clearAccountFilter}
      />

      {detailPanel ? (
        <View style={styles.drillPanel}>
          <InvestmentDrillHeader
            title={detailPanel === 'holdings' && selectedHolding
              ? `${selectedHolding.name}${selectedHolding.symbol ? ` ${selectedHolding.symbol}` : ''}`
              : DETAIL_TITLES[detailPanel]}
            trailing={detailTrailing}
            onBack={handleDrillBack}
            colors={colors}
          />

          <ScrollView
            style={styles.drillList}
            contentContainerStyle={drillScrollContentStyle}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
          >
            {detailPanel === 'holdings' ? (
              <View style={styles.drillSection}>
                {selectedHolding && selectedHoldingDetail ? (
                  <PositionDetailPanel
                    position={selectedHoldingDetail.position}
                    buys={selectedHoldingDetail.buys}
                    sells={selectedHoldingDetail.sells}
                    pnlMetrics={selectedHoldingDetail.pnlMetrics}
                  />
                ) : (
                  <>
                    <CompactSummaryBar
                      compact
                      style={styles.inlineSummary}
                      items={[
                        { label: '持股', value: `${pnl.rows.length} 檔` },
                        { label: '市值', value: formatMoney(pnl.summary.totalValuation) },
                        {
                          label: '未實現',
                          value: formatMoney(insights.unrealizedPnl, true),
                          valueColor: pnlColor(insights.unrealizedPnl, colors),
                        },
                      ]}
                    />
                    <Text style={styles.holdingGridHint}>點選個股查看庫存與成交明細</Text>
                    <HoldingsPickGrid
                      rows={pnl.rows}
                      onSelect={setSelectedHolding}
                    />
                  </>
                )}
              </View>
            ) : null}

            {detailPanel === 'realized' ? (
              <View style={styles.drillSection}>
                <CompactSummaryBar
                  compact
                  style={styles.inlineSummary}
                  items={[
                    {
                      label: '區間合計',
                      value: formatMoney(periodRealizedPnl, true),
                      valueColor: pnlColor(periodRealizedPnl, colors),
                    },
                    { label: '損益紀錄', value: `${rangeRealizedTrades.length} 筆` },
                    {
                      label: '全期合計',
                      value: formatMoney(insights.realizedPnl, true),
                      valueColor: pnlColor(insights.realizedPnl, colors),
                    },
                  ]}
                />
                <View style={styles.drillTablePanel}>
                  <RealizedTradesTable trades={rangeRealizedTrades} />
                </View>
              </View>
            ) : null}

            {detailPanel === 'trades' ? (
              <View style={styles.drillSection}>
                <CompactSummaryBar
                  compact
                  style={styles.inlineSummary}
                  items={[
                    {
                      label: '買入',
                      value: `${rangeBuyCount} 筆 · ${formatMoney(rangeBuyAmount)}${rangeCorporateActionCount > 0 ? ` · 配股 ${rangeCorporateActionCount} 筆` : ''}`,
                    },
                    { label: '賣出', value: `${rangeSellCount} 筆 · ${formatMoney(rangeSellAmount)}` },
                  ]}
                />
                <View style={styles.drillTablePanel}>
                  <StockTradesTable trades={rangeFilteredTrades} />
                </View>
              </View>
            ) : null}

            {detailPanel === 'issues' ? (
              <View style={styles.drillSection}>
                {filteredIssues.length === 0 ? (
                  <IssuesAllClearCard />
                ) : (
                  filteredIssues.map(issue => (
                    <IssueCard key={issue.id} issue={issue} />
                  ))
                )}
              </View>
            ) : null}

            {detailPanel === 'quality' ? (
              <View style={styles.drillSection}>
                {qualityIssues.length === 0 ? (
                  <QualityIssuesAllClearCard />
                ) : (
                  qualityIssues.map(issue => (
                    <QualityIssueCard key={issue.id} issue={issue} />
                  ))
                )}
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : (
        <ScrollView contentContainerStyle={scrollContentStyle}>
          {hasStockData ? (
            <InvestmentSummaryCard
              insights={insights}
              pnlSummary={pnl.summary}
              summarySplits={summarySplits}
              periodRealizedPnl={periodRealizedPnl}
              periodRealizedPercent={periodRealizedPercent}
              rangeRealizedTradeCount={rangeRealizedTrades.length}
              rangeTradeCount={rangeFilteredTrades.length}
              onOpenHoldings={openHoldingsDetail}
              onOpenRealized={openRealizedDetail}
              onOpenTrades={openTradesDetail}
            />
          ) : null}

          {hasStockData ? (
            chartsReady ? (
              <>
                <InvestmentTimelineSection
                  assetTimeline={assetTimeline}
                  periodReturn={periodReturn}
                />

                <InvestmentPnlSection
                  data={pnl}
                  onOpenMissingPrices={openMissingPricesSheet}
                />
              </>
            ) : (
              <View style={[styles.section, styles.chartLoading]}>
                <ActivityIndicator color={colors.primary} />
                <Text style={styles.chartLoadingText}>正在準備圖表…</Text>
              </View>
            )
          ) : null}

          {hasHuiQianData ? (
            <View style={styles.section}>
              <SectionHeader title="會錢" accent={colors.primary} />
              <HuiQianSection records={records} />
            </View>
          ) : null}

          <InvestmentSyncErrorBanner errors={syncErrors} />

          {hasStockData ? (
            <InvestmentDataStatusSection
              integrityItemCount={integrity.items.length}
              integrityErrorCount={integrity.errorCount}
              integrityWarningCount={integrity.warningCount}
              integrityInfoCount={integrity.infoCount}
              onOpenIntegrity={openIntegritySheet}
              noteIssueCount={filteredIssues.length}
              qualityIssueCount={qualityIssues.length}
              missingPriceCount={pnl.summary.missingPriceCount}
              stalePriceCount={quoteFreshness.stale}
              syncFailureCount={syncFailureCount}
              feeTotal={portfolio.totalFees}
              corporateActionCount={portfolio.corporateActions.length}
              unmatchedFeeCount={unmatchedFees.length}
              unmatchedFeeTotal={unmatchedFees.reduce((sum, fee) => sum + fee.amount, 0)}
              lastSyncLabel={lastSyncLabel}
              quoteDateLabel={quoteDateLabel}
              onOpenIssues={openIssuesDetail}
              onOpenQualityIssues={openQualityIssuesDetail}
              onOpenMissingPrices={openMissingPricesSheet}
              onOpenStalePrices={openStalePricesSheet}
              onOpenSyncErrors={openSyncErrorsSheet}
              onOpenUnmatchedFees={openUnmatchedFeesSheet}
            />
          ) : null}

        </ScrollView>
      )}

      {sheetVisible ? (
        <InvestmentDetailSheet
          visible
          content={sheetContent}
          onClose={closeSheet}
        />
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.surface },
  scrollContent: { paddingTop: 8, paddingHorizontal: 16, paddingBottom: 40, gap: 4 },
  drillScrollContent: { paddingHorizontal: 16, gap: 10, flexGrow: 1 },
  drillPanel: { flex: 1 },
  drillList: { flex: 1 },
  drillTablePanel: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    ...withContinuousRadius(RADIUS.sm),
    overflow: 'hidden',
  },
  inlineSummary: { marginHorizontal: 0, marginTop: 0 },
  section: { marginTop: 14 },
  drillSection: { gap: 8 },
  holdingGridHint: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  chartLoading: { alignItems: 'center', paddingVertical: 28 },
  chartLoadingText: { marginTop: 10, color: colors.textMuted, fontSize: 13 },
});
