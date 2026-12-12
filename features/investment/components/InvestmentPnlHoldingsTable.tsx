import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { formatDecimal } from '../../../utils/format';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors } from '../../../theme';
import { InvestmentPnlRow } from '../investmentPnlViewModel';
import {
  currentHoldingIsFullyPriced,
  currentHoldingValuation,
} from '../../../services/investment/portfolioService';
import type { InvestmentPnlSortKey } from './investmentPnlTableSort';
import {
  createInvestmentTableStyles,
  FrozenNameCell,
  formatQuotePrice,
  formatTableMoney,
  formatTablePercent,
  InvestmentTableShell,
  SortableTableHeader,
  TABLE_CELL_WIDTH,
  TableDataCell,
  tablePnlColor,
  type SortDirection,
} from './investmentTablePrimitives';

const HoldingsPnlRowCells = React.memo(function HoldingsPnlRowCells({
  row,
  colors,
  styles,
  totalMarketValue,
}: {
  row: InvestmentPnlRow;
  colors: AppColors;
  styles: ReturnType<typeof createInvestmentTableStyles>;
  totalMarketValue: number;
}) {
  const pnl = row.unrealizedPnl || 0;
  const fullyPriced = currentHoldingIsFullyPriced(row);
  const valuation = currentHoldingValuation(row);
  const hasPnl = row.unrealizedPnl !== undefined;
  const valueColor = hasPnl ? tablePnlColor(pnl, colors) : colors.yellow;
  const missingLabel = (row.pricedMarketValue ?? row.marketValue ?? 0) > 0
    ? '部分缺價'
    : '無法評價';

  return (
    <View style={styles.tableRow}>
      <TableDataCell
        styles={styles}
        primary={row.dayChange === undefined ? '—' : formatTableMoney(row.dayChange, true)}
        secondary={row.dayChangePercent === undefined ? '今日' : formatTablePercent(row.dayChangePercent, true)}
        primaryColor={row.dayChange === undefined ? colors.textMuted : tablePnlColor(row.dayChange, colors)}
        secondaryColor={row.dayChangePercent === undefined ? colors.textMuted : tablePnlColor(row.dayChangePercent, colors)}
      />
      <TableDataCell styles={styles} primary={formatQuotePrice(row.latestPrice)} />
      <TableDataCell
        styles={styles}
        primary={hasPnl ? formatTableMoney(pnl, true) : '—'}
        secondary={row.unrealizedPnlPercent === undefined
          ? (fullyPriced ? '無法評價' : missingLabel)
          : formatTablePercent(row.unrealizedPnlPercent, true)}
        primaryColor={valueColor}
        secondaryColor={row.unrealizedPnlPercent === undefined ? colors.textMuted : tablePnlColor(row.unrealizedPnlPercent, colors)}
      />
      <TableDataCell styles={styles} primary={formatDecimal(row.shares)} />
      <TableDataCell
        styles={styles}
        primary={formatTableMoney(row.averageCost)}
        secondary={formatTableMoney(row.totalCost)}
      />
      <TableDataCell
        styles={styles}
        primary={formatTableMoney(valuation)}
        primaryColor={fullyPriced ? undefined : colors.onSurfaceVariant}
        secondary={totalMarketValue > 0
          ? `${formatTablePercent((valuation / totalMarketValue) * 100)}${fullyPriced ? '' : ' · 成本計'}`
          : '—'}
      />
      {(['return5d', 'return20d', 'returnYtd'] as const).map(key => (
        <TableDataCell
          key={key}
          styles={styles}
          primary={row[key] === undefined ? '—' : formatTablePercent(row[key], true)}
          primaryColor={row[key] === undefined ? colors.textMuted : tablePnlColor(row[key] || 0, colors)}
        />
      ))}
      <TableDataCell
        styles={styles}
        primary={formatTableMoney(row.dividendIncome || 0, true)}
        primaryColor={row.dividendIncome ? colors.red : colors.textMuted}
      />
    </View>
  );
});

interface InvestmentPnlHoldingsTableProps {
  rows: InvestmentPnlRow[];
  sortKey: InvestmentPnlSortKey | null;
  sortDirection: SortDirection;
  onSort: (key: InvestmentPnlSortKey) => void;
  totalMarketValue: number;
}

export default function InvestmentPnlHoldingsTable({
  rows,
  sortKey,
  sortDirection,
  onSort,
  totalMarketValue,
}: InvestmentPnlHoldingsTableProps) {
  const { colors } = useAppTheme();
  const tableStyles = useMemo(() => createInvestmentTableStyles(colors), [colors]);
  const panelStyles = useMemo(() => createPanelStyles(colors), [colors]);
  const scrollWidth = TABLE_CELL_WIDTH * 10;

  if (rows.length === 0) {
    return <Text style={panelStyles.emptyText}>沒有可計算未實現損益的持股。</Text>;
  }

  return (
    <InvestmentTableShell
      styles={tableStyles}
      scrollWidth={scrollWidth}
      style={panelStyles.tableShellExtra}
      frozenHeader={(
        <SortableTableHeader
          label="庫存股"
          sortKey="symbol"
          activeKey={sortKey}
          direction={sortDirection}
          onSort={onSort}
          styles={tableStyles}
          frozen
        />
      )}
      frozenRows={rows.map(row => (
        <FrozenNameCell
          key={row.id}
          name={row.name}
          symbol={row.symbol}
          styles={tableStyles}
        />
      ))}
      scrollHeader={(
        <View style={tableStyles.tableHeaderRow}>
          <SortableTableHeader label="今日損益" sortKey="dayChange" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label="股價" sortKey="latestPrice" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label={`總損益\n報酬率`} sortKey="unrealizedPnl" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label="股數" sortKey="shares" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label={`均價\n總成本`} sortKey="averageCost" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label="市值" sortKey="marketValue" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label="近5日" sortKey="return5d" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label="近20日" sortKey="return20d" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label="今年以來" sortKey="returnYtd" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
          <SortableTableHeader label="股息收入" sortKey="dividendIncome" activeKey={sortKey} direction={sortDirection} onSort={onSort} styles={tableStyles} />
        </View>
      )}
      scrollRows={rows.map(row => (
        <HoldingsPnlRowCells
          key={row.id}
          row={row}
          colors={colors}
          styles={tableStyles}
          totalMarketValue={totalMarketValue}
        />
      ))}
    />
  );
}

const createPanelStyles = (colors: AppColors) => StyleSheet.create({
  tableShellExtra: { minHeight: 44 },
  emptyText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 12,
  },
});