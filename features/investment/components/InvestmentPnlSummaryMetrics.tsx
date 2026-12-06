import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors } from '../../../theme';
import { formatMoney, formatPercent, pnlColor } from '../../../utils/investmentFormat';
import { InvestmentPnlViewModel } from '../../../viewModels/investmentPnlViewModel';

export type InvestmentPnlSummaryExpansion = 'pnl' | 'value' | null;

interface InvestmentPnlSummaryMetricsProps {
  todayPnl: number;
  todayPnlPercent: number;
  summary: InvestmentPnlViewModel['summary'];
  expandedSummary: InvestmentPnlSummaryExpansion;
  onToggleExpanded: (key: 'pnl' | 'value') => void;
}

export default function InvestmentPnlSummaryMetrics({
  todayPnl,
  todayPnlPercent,
  summary,
  expandedSummary,
  onToggleExpanded,
}: InvestmentPnlSummaryMetricsProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.summaryMetrics}>
      <View style={styles.summaryMetric}>
        <View style={styles.metricTitleRow}>
          <Text style={styles.metricLabel}>今日損益</Text>
          <View style={styles.metricToggleSpacer} />
        </View>
        <Text style={[styles.metricValue, { color: pnlColor(todayPnl, colors) }]} numberOfLines={1}>
          {formatMoney(todayPnl, true)}
        </Text>
        <Text style={[styles.metricPercent, { color: pnlColor(todayPnl, colors) }]}>
          {formatPercent(todayPnlPercent, true)}
        </Text>
      </View>
      <View style={styles.metricDivider} />
      <View style={styles.summaryMetric}>
        <View style={styles.metricTitleRow}>
          <Text style={styles.metricLabel}>累積損益</Text>
          <Pressable
            onPress={() => onToggleExpanded('pnl')}
            style={styles.metricToggle}
            accessibilityRole="button"
            accessibilityLabel="展開累積損益明細"
          >
            <Ionicons
              name={expandedSummary === 'pnl' ? 'chevron-up' : 'pie-chart-outline'}
              size={14}
              color={colors.textMuted}
            />
          </Pressable>
        </View>
        <Text
          style={[styles.metricValue, { color: pnlColor(summary.unrealizedPnl, colors) }]}
          numberOfLines={1}
        >
          {formatMoney(summary.unrealizedPnl, true)}
        </Text>
        <Text style={[styles.metricPercent, { color: pnlColor(summary.unrealizedPnl, colors) }]}>
          {formatPercent(summary.unrealizedPnlPercent, true)}
        </Text>
      </View>
      <View style={styles.metricDivider} />
      <View style={styles.summaryMetric}>
        <View style={styles.metricTitleRow}>
          <Text style={styles.metricLabel}>股票市值</Text>
          <Pressable
            onPress={() => onToggleExpanded('value')}
            style={styles.metricToggle}
            accessibilityRole="button"
            accessibilityLabel="展開股票市值配置"
          >
            <Ionicons
              name={expandedSummary === 'value' ? 'chevron-up' : 'pie-chart-outline'}
              size={14}
              color={colors.textMuted}
            />
          </Pressable>
        </View>
        <Text style={styles.metricValue} numberOfLines={1}>{formatMoney(summary.marketValue)}</Text>
        <Text style={styles.metricPercent}>成本 {formatMoney(summary.evaluatedCost)}</Text>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  summaryMetrics: {
    flexDirection: 'row',
    minHeight: 62,
    paddingVertical: 2,
  },
  summaryMetric: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    marginVertical: 6,
    backgroundColor: colors.outlineVariant,
  },
  metricTitleRow: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricToggle: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricToggleSpacer: {
    width: 28,
    height: 28,
  },
  metricLabel: {
    fontSize: 10,
    color: colors.onSurfaceVariant,
    fontWeight: '600',
  },
  metricValue: {
    marginTop: 1,
    fontSize: 15,
    lineHeight: 18,
    color: colors.onSurface,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  metricPercent: {
    marginTop: 1,
    fontSize: 9,
    lineHeight: 12,
    color: colors.textMuted,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});