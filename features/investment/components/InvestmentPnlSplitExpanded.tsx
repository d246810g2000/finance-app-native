import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PieChart } from 'react-native-gifted-charts';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { formatMoney, formatPercent } from '../../../utils/investmentFormat';
import {
  InvestmentPnlSplit,
  InvestmentPnlViewModel,
} from '../../../viewModels/investmentPnlViewModel';

function splitColor(id: InvestmentPnlSplit['id'], colors: AppColors): string {
  if (id === 'profit') return colors.red;
  if (id === 'loss') return colors.green;
  return colors.divider;
}

interface InvestmentPnlSplitExpandedProps {
  splits: InvestmentPnlSplit[];
  summary: InvestmentPnlViewModel['summary'];
}

export default function InvestmentPnlSplitExpanded({
  splits,
  summary,
}: InvestmentPnlSplitExpandedProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const chartSplits = splits.filter(split => split.id !== 'flat' && split.value > 0);

  return (
    <View style={[styles.expandedSummary, styles.pnlDistribution]}>
      <View style={styles.pnlChartColumn}>
        <PieChart
          data={chartSplits.map(split => ({
            value: Math.max(split.value, 1),
            color: splitColor(split.id, colors),
          }))}
          donut
          radius={39}
          innerRadius={25}
        />
        <View style={styles.pnlChartLegend}>
          {chartSplits.map(split => (
            <View key={split.id} style={styles.pnlChartLegendItem}>
              <View style={[styles.legendDot, { backgroundColor: splitColor(split.id, colors) }]} />
              <Text style={[styles.pnlChartLegendText, { color: splitColor(split.id, colors) }]}>
                {formatPercent(split.weight)}
              </Text>
            </View>
          ))}
        </View>
        <Text style={styles.pnlChartCaption}>盈虧市值佔比</Text>
      </View>
      <View style={styles.pnlDistributionDetails}>
        <View style={[styles.pnlDetailGroup, { borderLeftColor: colors.red }]}>
          <Text style={styles.pnlDetailLabel}>
            獲利檔數 · <Text style={styles.pnlDetailValue}>{summary.profitCount} 檔</Text>
          </Text>
          <Text style={[styles.pnlDetailAmount, { color: colors.red }]}>
            獲利金額 · {formatMoney(summary.profitPnl, true)}
          </Text>
        </View>
        <View style={[styles.pnlDetailGroup, { borderLeftColor: colors.green }]}>
          <Text style={styles.pnlDetailLabel}>
            虧損檔數 · <Text style={styles.pnlDetailValue}>{summary.lossCount} 檔</Text>
          </Text>
          <Text style={[styles.pnlDetailAmount, { color: colors.green }]}>
            虧損金額 · {formatMoney(summary.lossPnl, true)}
          </Text>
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
  pnlDistribution: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 104,
    gap: 14,
  },
  pnlChartColumn: {
    width: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pnlChartLegend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: -2,
  },
  pnlChartLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  pnlChartLegendText: { fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pnlChartCaption: { marginTop: 2, fontSize: 10, color: colors.onSurfaceVariant },
  pnlDistributionDetails: { flex: 1, minWidth: 0, gap: 8 },
  pnlDetailGroup: {
    paddingLeft: 8,
    borderLeftWidth: 2,
    gap: 2,
  },
  pnlDetailLabel: { fontSize: 11, color: colors.onSurfaceVariant, fontWeight: '600' },
  pnlDetailValue: { color: colors.onSurface, fontWeight: '800', fontVariant: ['tabular-nums'] },
  pnlDetailAmount: { fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  legendDot: {
    width: 8,
    height: 8,
    ...withContinuousRadius(RADIUS.full),
  },
});