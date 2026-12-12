import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PieChart } from 'react-native-gifted-charts';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { formatMoney, formatPercent } from '../investmentFormat';
import { InvestmentPnlRow } from '../investmentPnlViewModel';
import { currentHoldingValuation } from '../../../services/investment/portfolioService';

interface InvestmentMarketAllocationExpandedProps {
  allocationRows: InvestmentPnlRow[];
  marketValue: number;
  allocationChartData: { value: number; color: string }[];
  allocationColors: string[];
}

export default function InvestmentMarketAllocationExpanded({
  allocationRows,
  marketValue,
  allocationChartData,
  allocationColors,
}: InvestmentMarketAllocationExpandedProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (allocationRows.length === 0) {
    return (
      <View style={styles.expandedSummary}>
        <Text style={styles.emptyText}>目前沒有可估值持股。</Text>
      </View>
    );
  }

  return (
    <View style={styles.expandedSummary}>
      <View style={styles.allocationExpanded}>
        <View style={styles.allocationChart}>
          <PieChart
            data={allocationChartData}
            donut
            radius={54}
            innerRadius={34}
            centerLabelComponent={() => (
              <View style={styles.allocationCenter}>
                <Text style={styles.allocationCenterValue}>{formatMoney(marketValue)}</Text>
                <Text style={styles.allocationCenterLabel}>股票市值</Text>
              </View>
            )}
          />
        </View>
        <View style={styles.allocationLegendCompact}>
          {allocationRows.map((row, index) => {
            const weight = marketValue > 0
              ? (currentHoldingValuation(row) / marketValue) * 100
              : 0;
            return (
              <View key={row.id} style={styles.allocationLine}>
                <View
                  style={[styles.legendDot, { backgroundColor: allocationColors[index % allocationColors.length] }]}
                />
                <Text style={styles.expandedLineLabel} numberOfLines={1}>{row.name}</Text>
                <Text style={styles.expandedLineValue}>{formatPercent(weight)}</Text>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  expandedSummary: {
    paddingTop: 10,
    paddingBottom: 2,
    paddingHorizontal: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    gap: 6,
  },
  allocationExpanded: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 122,
    gap: 12,
  },
  allocationChart: {
    width: 126,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allocationCenter: { alignItems: 'center' },
  allocationCenterValue: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.onSurface,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  allocationCenterLabel: { fontSize: 9, color: colors.textMuted },
  allocationLegendCompact: { flex: 1, minWidth: 0, gap: 2 },
  allocationLine: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 25,
    gap: 7,
  },
  expandedLineLabel: {
    flex: 1,
    minWidth: 0,
    color: colors.onSurfaceVariant,
    fontSize: 12,
    fontWeight: '600',
  },
  expandedLineValue: {
    color: colors.onSurface,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  legendDot: {
    width: 8,
    height: 8,
    ...withContinuousRadius(RADIUS.full),
  },
  emptyText: {
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: 12,
  },
});