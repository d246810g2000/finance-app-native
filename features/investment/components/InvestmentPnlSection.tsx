import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import SectionHeader from '../../../components/ui/SectionHeader';
import {
  InvestmentPnlViewModel,
} from '../investmentPnlViewModel';
import { currentHoldingValuation } from '../../../services/investment/portfolioService';
import InvestmentMarketAllocationExpanded from './InvestmentMarketAllocationExpanded';
import InvestmentPnlHoldingsTable from './InvestmentPnlHoldingsTable';
import InvestmentPnlSplitExpanded from './InvestmentPnlSplitExpanded';
import InvestmentPnlSummaryMetrics, {
  type InvestmentPnlSummaryExpansion,
} from './InvestmentPnlSummaryMetrics';
import {
  type InvestmentPnlSortKey,
  sortInvestmentPnlRows,
} from './investmentPnlTableSort';
import type { SortDirection } from './investmentTablePrimitives';

const TOP_ROW_COUNT = 5;

interface InvestmentPnlSectionProps {
  data: InvestmentPnlViewModel;
  onOpenMissingPrices: () => void;
}

export default function InvestmentPnlSection({
  data,
  onOpenMissingPrices,
}: InvestmentPnlSectionProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { summary, splits, topRows, rows } = data;
  const [showAllRows, setShowAllRows] = useState(false);
  const visibleRows = showAllRows ? rows : topRows;
  const todayPnl = rows.reduce((total, row) => total + (row.dayChange || 0), 0);
  // Only movers can contribute day P&L; unpriced holdings must not dilute the percent.
  const todayBase = summary.dayPnlBase;
  const todayPnlPercent = todayBase > 0 ? (todayPnl / todayBase) * 100 : 0;
  const [expandedSummary, setExpandedSummary] = useState<InvestmentPnlSummaryExpansion>(null);
  const allocationRows = useMemo(
    () => rows
      .filter(row => currentHoldingValuation(row) > 0)
      .sort((left, right) => currentHoldingValuation(right) - currentHoldingValuation(left)),
    [rows],
  );
  const allocationColors = useMemo(
    () => [colors.blue, colors.yellow, colors.red, colors.green, colors.primary],
    [colors],
  );
  const allocationChartData = useMemo(
    () => allocationRows.map((row, index) => ({
      value: Math.max(Math.round(currentHoldingValuation(row)), 1),
      color: allocationColors[index % allocationColors.length],
    })),
    [allocationRows, allocationColors],
  );
  const [sortKey, setSortKey] = useState<InvestmentPnlSortKey | null>(null);
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const sortedRows = useMemo(
    () => sortInvestmentPnlRows(rows, sortKey, sortDirection),
    [rows, sortDirection, sortKey],
  );
  const tableRows = showAllRows
    ? sortedRows
    : sortKey
      ? sortedRows.slice(0, TOP_ROW_COUNT)
      : visibleRows;

  const handleToggleExpanded = useCallback((key: 'pnl' | 'value') => {
    setExpandedSummary(current => (current === key ? null : key));
  }, []);

  const handleSort = useCallback((key: InvestmentPnlSortKey) => {
    if (sortKey === key) {
      setSortDirection(direction => (direction === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDirection(key === 'symbol' ? 'asc' : 'desc');
    }
  }, [sortKey]);

  const handleToggleShowAllRows = useCallback(() => {
    setShowAllRows(value => !value);
  }, []);

  return (
    <View style={styles.section}>
      <SectionHeader
        title="庫存股"
        accent={colors.red}
      />

      <View style={[styles.panel, { borderColor: colors.outlineVariant }]}>
        <InvestmentPnlSummaryMetrics
          todayPnl={todayPnl}
          todayPnlPercent={todayPnlPercent}
          summary={summary}
          expandedSummary={expandedSummary}
          onToggleExpanded={handleToggleExpanded}
        />

        {expandedSummary === 'pnl' ? (
          <InvestmentPnlSplitExpanded splits={splits} summary={summary} />
        ) : null}

        {expandedSummary === 'value' ? (
          <InvestmentMarketAllocationExpanded
            allocationRows={allocationRows}
            marketValue={summary.totalValuation}
            allocationChartData={allocationChartData}
            allocationColors={allocationColors}
          />
        ) : null}

        <View style={styles.rowDivider} />

        <InvestmentPnlHoldingsTable
          rows={tableRows}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSort={handleSort}
          totalMarketValue={summary.totalValuation}
        />

        {summary.missingPriceCount > 0 ? (
          <Pressable
            onPress={onOpenMissingPrices}
            style={({ pressed }) => [styles.missingButton, pressed && styles.missingButtonPressed]}
            accessibilityRole="button"
            accessibilityLabel={`缺收盤價 ${summary.missingPriceCount} 檔，查看明細`}
          >
            <Ionicons name="alert-circle-outline" size={16} color={colors.yellow} />
            <Text style={styles.missingText}>
              缺收盤價 {summary.missingPriceCount} 檔，成本已計入市值、未計入損益
            </Text>
            <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
          </Pressable>
        ) : null}

        {rows.length > TOP_ROW_COUNT ? (
          <Pressable
            onPress={handleToggleShowAllRows}
            style={({ pressed }) => [styles.allButton, pressed && styles.allButtonPressed]}
            accessibilityRole="button"
            accessibilityLabel={showAllRows ? '收合持股' : `查看更多持股，共 ${rows.length} 檔`}
          >
            <Text style={styles.allText}>{showAllRows ? '收合' : '查看更多'}</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  section: { marginTop: 14 },
  panel: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    ...withContinuousRadius(RADIUS.sm),
    padding: 12,
    gap: 12,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
  },
  missingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 10,
    backgroundColor: colors.surfaceVariant,
    ...withContinuousRadius(RADIUS.xs),
  },
  missingButtonPressed: { backgroundColor: colors.statePressed },
  missingText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: colors.onSurfaceVariant,
  },
  allButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
  },
  allButtonPressed: { opacity: 0.72 },
  allText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
});