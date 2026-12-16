import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import type { InvestmentPnlSplit, InvestmentPnlSummary } from '../investmentPnlViewModel';
import { formatMoney, formatPercent, pnlColor } from '../investmentFormat';

interface InvestmentSummaryInsights {
  totalMarketValue: number;
  dayPnl: number;
  dayPnlPercent: number;
  dayAdvances: number;
  dayDeclines: number;
}

interface InvestmentSummaryCardProps {
  insights: InvestmentSummaryInsights;
  pnlSummary: InvestmentPnlSummary;
  summarySplits: InvestmentPnlSplit[];
  periodRealizedPnl: number;
  periodRealizedPercent: number | undefined;
  rangeRealizedTradeCount: number;
  rangeTradeCount: number;
  integrityErrorCount: number;
  integrityWarningCount: number;
  onOpenIntegrity: () => void;
  onOpenHoldings: () => void;
  onOpenRealized: () => void;
  onOpenTrades: () => void;
}

export default function InvestmentSummaryCard({
  insights,
  pnlSummary,
  summarySplits,
  periodRealizedPnl,
  periodRealizedPercent,
  rangeRealizedTradeCount,
  rangeTradeCount,
  integrityErrorCount,
  integrityWarningCount,
  onOpenIntegrity,
  onOpenHoldings,
  onOpenRealized,
  onOpenTrades,
}: InvestmentSummaryCardProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.summaryCard}>
      <LinearGradient
        colors={colors.accentGradientShape as [string, string]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.summaryCardAccent}
      />
      <Text style={styles.summaryHeadlineLabel}>總市值</Text>
      <Text
        style={styles.summaryHeadlineValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        selectable
      >
        {formatMoney(pnlSummary.totalValuation)}
      </Text>
      {integrityErrorCount > 0 || integrityWarningCount > 0 ? (
        <Pressable
          onPress={onOpenIntegrity}
          style={({ pressed }) => [styles.statusCapsuleRow, pressed && styles.metricItemPressed]}
          accessibilityRole="button"
          accessibilityLabel={`資料狀態：${integrityErrorCount} 錯誤，${integrityWarningCount} 警告，查看完整性中心`}
          accessibilityHint="開啟資料完整性中心"
        >
          {integrityErrorCount > 0 ? (
            <View style={[styles.statusCapsule, { backgroundColor: colors.redLight }]}>
              <Ionicons name="alert-circle-outline" size={12} color={colors.red} />
              <Text style={[styles.statusCapsuleText, { color: colors.red }]}>
                {integrityErrorCount} 錯誤
              </Text>
            </View>
          ) : null}
          {integrityWarningCount > 0 ? (
            <View style={[styles.statusCapsule, { backgroundColor: colors.yellowLight }]}>
              <Ionicons name="warning-outline" size={12} color={colors.yellow} />
              <Text style={[styles.statusCapsuleText, { color: colors.yellow }]}>
                {integrityWarningCount} 警告
              </Text>
            </View>
          ) : null}
          <Text style={styles.statusCapsuleLink}>查看</Text>
          <Ionicons name="chevron-forward" size={12} color={colors.primary} />
        </Pressable>
      ) : null}
      <View style={styles.segBarContainer}>
        <View style={styles.segBarTrack}>
          {summarySplits.map(split => (
            <View
              key={split.id}
              style={[styles.segBarFill, {
                width: `${split.weight}%`,
                backgroundColor: split.id === 'profit'
                  ? colors.red
                  : split.id === 'loss'
                    ? colors.green
                    : colors.divider,
              }]}
            />
          ))}
        </View>
        <View style={styles.segLegendRow}>
          {summarySplits.map(split => (
            <View key={split.id} style={styles.segLegendItem}>
              <View
                style={[styles.segLegendDot, {
                  backgroundColor: split.id === 'profit'
                    ? colors.red
                    : split.id === 'loss'
                      ? colors.green
                      : colors.divider,
                }]}
              />
              <Text style={styles.segLegendText}>
                {split.label} {formatPercent(split.weight)}
              </Text>
            </View>
          ))}
          <Text style={styles.segLegendNote}>紅漲綠跌</Text>
        </View>
      </View>

      <View style={styles.metricsGrid}>
        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <View
              style={styles.metricHit}
              accessibilityLabel={`今日損益 ${formatMoney(insights.dayPnl, true)}，${insights.dayAdvances} 漲 ${insights.dayDeclines} 跌`}
            >
              <View style={styles.metricLabelRow}>
                <Ionicons name="pulse-outline" size={12} color={colors.blue} />
                <Text style={styles.metricLabel}>今日</Text>
              </View>
              <Text
                style={[styles.metricValue, { color: pnlColor(insights.dayPnl, colors) }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              >
                {formatMoney(insights.dayPnl, true)}
              </Text>
              <Text
                style={[styles.metricSubValue, { color: pnlColor(insights.dayPnl, colors) }]}
                numberOfLines={1}
              >
                {formatPercent(insights.dayPnlPercent, true)}
              </Text>
            </View>
          </View>
          <View style={styles.metricDividerV} />
          <View style={styles.metricItem}>
            <Pressable
              onPress={onOpenHoldings}
              style={({ pressed }) => [styles.metricHit, pressed && styles.metricItemPressed]}
              accessibilityRole="button"
              accessibilityLabel={`未實現損益 ${formatMoney(pnlSummary.unrealizedPnl, true)}，報酬率 ${formatPercent(pnlSummary.unrealizedPnlPercent, true)}，${pnlSummary.profitCount} 獲利 ${pnlSummary.lossCount} 虧損，查看持股`}
              accessibilityHint="開啟未實現持股"
            >
              <View style={styles.metricLabelRow}>
                <Ionicons name="trending-up-outline" size={12} color={colors.primary} />
                <Text style={styles.metricLabel}>未實現</Text>
                <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
              </View>
              <Text
                style={[styles.metricValue, { color: pnlColor(pnlSummary.unrealizedPnl, colors) }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              >
                {formatMoney(pnlSummary.unrealizedPnl, true)}
              </Text>
              <Text
                style={[styles.metricSubValue, { color: pnlColor(pnlSummary.unrealizedPnlPercent, colors) }]}
                numberOfLines={1}
              >
                {formatPercent(pnlSummary.unrealizedPnlPercent, true)}
              </Text>
            </Pressable>
          </View>
          <View style={styles.metricDividerV} />
          <View style={styles.metricItem}>
            <Pressable
              onPress={onOpenRealized}
              style={({ pressed }) => [styles.metricHit, pressed && styles.metricItemPressed]}
              accessibilityRole="button"
              accessibilityLabel={`期間已實現 ${formatMoney(periodRealizedPnl, true)}，報酬率 ${periodRealizedPercent === undefined ? '無法評價' : formatPercent(periodRealizedPercent, true)}，${rangeRealizedTradeCount} 筆`}
              accessibilityHint="開啟已實現損益紀錄"
            >
              <View style={styles.metricLabelRow}>
                <Ionicons name="checkmark-done-outline" size={12} color={colors.primary} />
                <Text style={styles.metricLabel}>已實現</Text>
                <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
              </View>
              <Text
                style={[styles.metricValue, { color: pnlColor(periodRealizedPnl, colors) }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.72}
              >
                {formatMoney(periodRealizedPnl, true)}
              </Text>
              <Text
                style={[styles.metricSubValue, {
                  color: periodRealizedPercent === undefined
                    ? colors.textMuted
                    : pnlColor(periodRealizedPercent, colors),
                }]}
                numberOfLines={1}
              >
                {periodRealizedPercent === undefined ? '—' : formatPercent(periodRealizedPercent, true)}
              </Text>
            </Pressable>
          </View>
          <View style={styles.metricDividerV} />
          <View style={[styles.metricItem, styles.metricItemTrade]}>
            <Pressable
              onPress={onOpenTrades}
              style={({ pressed }) => [styles.metricHit, pressed && styles.metricItemPressed]}
              accessibilityRole="button"
              accessibilityLabel={`期間交易 ${rangeTradeCount} 筆`}
              accessibilityHint="開啟交易紀錄"
            >
              <View style={styles.metricLabelRow}>
                <Ionicons name="swap-horizontal-outline" size={12} color={colors.textSecondary} />
                <Text style={styles.metricLabel}>交易</Text>
                <Ionicons name="chevron-forward" size={11} color={colors.textMuted} />
              </View>
              <Text style={styles.metricValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72}>
                {rangeTradeCount}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  summaryCard: {
    backgroundColor: colors.surfaceContainer,
    ...withContinuousRadius(RADIUS.md),
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    marginBottom: 6,
    overflow: 'hidden',
  },
  summaryCardAccent: { position: 'absolute', top: 0, left: 0, right: 0, height: 3 },
  summaryHeadlineLabel: { fontSize: 12, fontWeight: '700', color: colors.onSurfaceVariant },
  summaryHeadlineValue: {
    marginTop: 4,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '800',
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  statusCapsuleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    minHeight: 32,
    alignSelf: 'flex-start',
  },
  statusCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  statusCapsuleText: { fontSize: 11, fontWeight: '800' },
  statusCapsuleLink: { fontSize: 11, fontWeight: '700', color: colors.primary },
  segBarContainer: { marginTop: 14, marginBottom: 14 },
  segBarTrack: {
    flexDirection: 'row',
    height: 10,
    backgroundColor: colors.divider,
    borderRadius: 5,
    overflow: 'hidden',
  },
  segBarFill: { height: '100%' },
  segLegendRow: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 8, flexWrap: 'wrap' },
  segLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  segLegendDot: { width: 8, height: 8, borderRadius: 4 },
  segLegendText: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  segLegendNote: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  metricsGrid: {
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: 12,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 54,
  },
  metricItem: { flex: 1, minWidth: 0, alignItems: 'center' },
  metricItemTrade: { flex: 0.68 },
  metricHit: { alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: 44 },
  metricItemPressed: { opacity: 0.75 },
  metricLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted, letterSpacing: -0.2 },
  metricLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 4 },
  metricValue: { fontSize: 15, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  metricSubValue: {
    marginTop: 2,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  metricDividerV: { width: 1, height: 32, backgroundColor: colors.divider },
});