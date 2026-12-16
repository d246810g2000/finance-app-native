import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-gifted-charts';
import { AppColors, RADIUS } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import type { InvestmentAssetTimelinePoint } from '../../../services/investment/investmentTimelineService';
import type { PortfolioPeriodReturn } from '../../../services/investment/investmentReturnService';
import SectionHeader from '../../../components/ui/SectionHeader';
import { formatCompactAmount, formatYearMonthShort } from '../../../utils/format';
import { describePeriodReturnEstimate, formatMoney, formatPercent, pnlColor } from '../investmentFormat';

const Y_AXIS_LABEL_WIDTH = 36;
const CHART_SPACING = 32;

interface InvestmentTimelineSectionProps {
  assetTimeline: InvestmentAssetTimelinePoint[];
  periodReturn?: PortfolioPeriodReturn;
  /** Selected date range shown next to the period return so it is not a memory bridge. */
  rangeLabel?: string;
}

export default function InvestmentTimelineSection({
  assetTimeline,
  periodReturn,
  rangeLabel,
}: InvestmentTimelineSectionProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [plotWidth, setPlotWidth] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  const handleChartWrapLayout = useCallback((event: LayoutChangeEvent) => {
    const containerWidth = event.nativeEvent.layout.width;
    const nextPlotWidth = Math.max(0, Math.floor(containerWidth - Y_AXIS_LABEL_WIDTH));
    setPlotWidth(prev => prev === nextPlotWidth ? prev : nextPlotWidth);
  }, []);

  const chartData = useMemo(() => {
    const total = assetTimeline.length;
    const labelEvery = total > 8 ? Math.ceil(total / 6) : 1;
    return assetTimeline.map((point, index) => {
      const showLabel = labelEvery === 1 || index % labelEvery === 0 || index === total - 1;
      const pointColor = point.source === 'estimate'
        ? colors.yellow
        : point.source === 'missing'
          ? colors.textMuted
          : colors.primary;
      return {
        value: point.value,
        label: formatYearMonthShort(point.month),
        dataPointText: showLabel ? formatCompactAmount(point.value) : undefined,
        textColor: colors.textMuted,
        textFontSize: 11,
        textShiftY: -10,
        dataPointColor: pointColor,
        dataPointRadius: point.source === 'close' ? 3 : 4.5,
      };
    });
  }, [assetTimeline, colors]);
  const maxValue = Math.max(...assetTimeline.map(point => point.value), 1);
  const estimatedMonthCount = assetTimeline.filter(point => point.source === 'estimate').length;
  const missingMonthCount = assetTimeline.filter(point => point.source === 'missing').length;
  const hasEstimatedMonth = estimatedMonthCount > 0;
  const hasMissingMonth = missingMonthCount > 0;
  const sourceLegend = useMemo(() => [
    { key: 'close', color: colors.primary, label: '實際收盤' },
    ...(hasEstimatedMonth
      ? [{ key: 'estimate', color: colors.yellow, label: '以成交價估算' }]
      : []),
    ...(hasMissingMonth
      ? [{ key: 'missing', color: colors.textMuted, label: '缺價未計入' }]
      : []),
  ], [colors.primary, colors.textMuted, colors.yellow, hasEstimatedMonth, hasMissingMonth]);
  const chartSpacing = useMemo(() => {
    if (plotWidth <= 0 || chartData.length <= 1) return CHART_SPACING;
    return Math.max(
      28,
      Math.min(CHART_SPACING, (plotWidth - 24) / Math.max(chartData.length - 1, 1)),
    );
  }, [chartData.length, plotWidth]);

  useEffect(() => {
    if (plotWidth <= 0 || chartData.length <= 1) return undefined;
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [chartData, plotWidth]);

  const showChart = chartData.length > 1;
  const estimateDetail = periodReturn ? describePeriodReturnEstimate(periodReturn) : null;
  const hasPeriodReturn = periodReturn?.returnPercent !== undefined;
  const estimateLabel = periodReturn?.estimated ? '（估算）' : '';
  const returnScope = rangeLabel ? ` ${rangeLabel}` : '';

  return (
    <View style={styles.section}>
      {showChart || hasPeriodReturn ? (
        <>
          <SectionHeader
            title="資產累積"
            accent={colors.primary}
          />
          <View style={styles.chartWrap} onLayout={handleChartWrapLayout}>
            {showChart ? (
              <>
                <Text style={styles.chartCaption}>
                  每月月底持股市值
                  {hasEstimatedMonth ? ` · ${estimatedMonthCount} 個月以成交價估算` : ''}
                  {hasMissingMonth ? ` · ${missingMonthCount} 個月缺價未計入` : ''}
                </Text>
                <View style={styles.legendRow}>
                  {sourceLegend.map(item => (
                    <View key={item.key} style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: item.color }]} />
                      <Text style={styles.legendText}>{item.label}</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : null}
            {hasPeriodReturn && periodReturn?.returnPercent !== undefined ? (
              <Text
                style={[styles.chartReturn, { color: pnlColor(periodReturn.returnPercent, colors) }]}
                accessibilityLabel={`期間報酬${returnScope}${estimateLabel} ${formatPercent(periodReturn.returnPercent, true)}，淨投入 ${formatMoney(periodReturn.netFlows, true)}`}
              >
                期間報酬{returnScope}{estimateLabel} {formatPercent(periodReturn.returnPercent, true)}
                {' · '}淨投入 {formatMoney(periodReturn.netFlows, true)}
              </Text>
            ) : null}
            {estimateDetail ? (
              <View style={styles.caveatRow}>
                <Ionicons name="alert-circle-outline" size={13} color={colors.yellow} />
                <Text style={[styles.chartNote, { color: colors.yellow }]}>
                  估算原因：{estimateDetail}
                </Text>
              </View>
            ) : null}
            {showChart && plotWidth > 0 ? (
              <LineChart
                scrollRef={scrollRef}
                data={chartData}
                areaChart
                curved
                color={colors.primary}
                startFillColor={colors.primary}
                endFillColor={colors.primary}
                startOpacity={0.2}
                endOpacity={0.02}
                thickness={2.5}
                hideDataPoints={false}
                overflowTop={18}
                maxValue={maxValue * 1.25}
                noOfSections={3}
                spacing={chartSpacing}
                initialSpacing={12}
                endSpacing={24}
                scrollToEnd
                scrollAnimation={false}
                showScrollIndicator
                indicatorColor="default"
                nestedScrollEnabled
                rulesColor={colors.divider}
                yAxisThickness={0}
                xAxisThickness={0}
                yAxisLabelWidth={Y_AXIS_LABEL_WIDTH}
                parentWidth={plotWidth + Y_AXIS_LABEL_WIDTH}
                yAxisTextStyle={{ color: colors.textMuted, fontSize: 11 }}
                xAxisLabelTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                width={plotWidth}
                height={148}
                formatYLabel={value => formatCompactAmount(Number(value))}
              />
            ) : null}
            <View style={styles.caveatRow}>
              <Ionicons name="warning-outline" size={13} color={colors.textMuted} />
              <Text style={styles.chartNote}>
                價格未做除權息還原，長期報酬可能偏低
              </Text>
            </View>
          </View>
        </>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  section: { marginTop: 14, minWidth: 0 },
  chartWrap: {
    marginTop: 0,
    padding: 14,
    paddingTop: 10,
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    borderRadius: RADIUS.md,
  },
  chartCaption: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.onSurfaceVariant,
    marginBottom: 6,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  chartReturn: {
    marginTop: -4,
    marginBottom: 6,
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  caveatRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    marginTop: 4,
  },
  chartNote: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
    color: colors.textMuted,
  },
});
