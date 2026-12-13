import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import {
  PortfolioQualityIssue,
  PortfolioQualityIssueKind,
} from '../../../services/investment/portfolioService';
import { formatDate, formatMoney } from '../investmentFormat';
import { formatDecimal } from '../../../utils/format';

const KIND_LABELS: Record<PortfolioQualityIssueKind, string> = {
  unmatched_sell: '賣出未配對',
  cost_price_mismatch: '成本價差異',
  sale_proceeds_mismatch: '入帳價金差異',
  missing_buy_price: '缺買入價',
  missing_sell_price: '缺賣出價',
  dividend_amount_mismatch: '股息金額差異',
};

interface QualityIssueCardProps {
  issue: PortfolioQualityIssue;
}

export default function QualityIssueCard({ issue }: QualityIssueCardProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isCostMismatch = issue.kind === 'cost_price_mismatch';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.badge, { backgroundColor: colors.redLight }]}>
          <Text style={[styles.badgeText, { color: colors.red }]}>
            {KIND_LABELS[issue.kind]}
          </Text>
        </View>
        <Text style={styles.date}>{formatDate(issue.date)}</Text>
        <Text style={styles.shares}>{formatDecimal(issue.shares)} 股</Text>
      </View>

      <Text style={styles.title} numberOfLines={1}>
        {issue.name}
        {issue.symbol ? ` ${issue.symbol}` : ''}
      </Text>
      <Text style={styles.account} numberOfLines={1}>{issue.account}</Text>
      <Text style={styles.message}>{issue.message}</Text>

      {issue.kind === 'unmatched_sell' && issue.unmatchedShares !== undefined ? (
        <View style={styles.metrics}>
          <Text style={styles.metricLabel}>未配對股數</Text>
          <Text style={[styles.metricValue, { color: colors.red }]}>
            {formatDecimal(issue.unmatchedShares)} 股
          </Text>
        </View>
      ) : null}

      {isCostMismatch && issue.expectedCost !== undefined && issue.noteCost !== undefined ? (
        <View style={styles.metrics}>
          <Text style={styles.metricLabel}>FIFO 成本</Text>
          <Text style={styles.metricValue}>{formatMoney(issue.expectedCost)}</Text>
          <Text style={styles.metricLabel}>備註成本</Text>
          <Text style={styles.metricValue}>{formatMoney(issue.noteCost)}</Text>
          <Text style={styles.metricLabel}>差額</Text>
          <Text style={[styles.metricValue, { color: colors.red }]}>
            {formatMoney(issue.difference ?? 0, true)}
          </Text>
        </View>
      ) : null}

      {issue.kind === 'dividend_amount_mismatch' && issue.expectedCost !== undefined && issue.noteCost !== undefined ? (
        <View style={styles.metrics}>
          <Text style={styles.metricLabel}>實際入帳</Text>
          <Text style={styles.metricValue}>{formatMoney(issue.expectedCost)}</Text>
          <Text style={styles.metricLabel}>備註預期</Text>
          <Text style={styles.metricValue}>{formatMoney(issue.noteCost)}</Text>
          <Text style={styles.metricLabel}>差額</Text>
          <Text style={[styles.metricValue, { color: colors.red }]}>
            {formatMoney(issue.difference ?? 0, true)}
          </Text>
        </View>
      ) : null}

      {issue.kind === 'sale_proceeds_mismatch' && issue.expectedCost !== undefined && issue.noteCost !== undefined ? (
        <View style={styles.metrics}>
          <Text style={styles.metricLabel}>實際入帳</Text>
          <Text style={styles.metricValue}>{formatMoney(issue.expectedCost)}</Text>
          <Text style={styles.metricLabel}>備註價金</Text>
          <Text style={styles.metricValue}>{formatMoney(issue.noteCost)}</Text>
          <Text style={styles.metricLabel}>差額</Text>
          <Text style={[styles.metricValue, { color: colors.red }]}>
            {formatMoney(issue.difference ?? 0, true)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function QualityIssuesAllClearCard() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.cleanCard, { backgroundColor: colors.greenLight }]}>
      <Ionicons name="checkmark-circle" size={18} color={colors.green} />
      <Text style={[styles.cleanText, { color: colors.green }]}>
        目前 FIFO 配對、股息與入帳價金一致
      </Text>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    ...withContinuousRadius(RADIUS.sm),
    padding: 12,
    marginBottom: 10,
    gap: 6,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    ...withContinuousRadius(RADIUS.full),
  },
  badgeText: { fontSize: 11, fontWeight: '800' },
  date: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  shares: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  title: { fontSize: 14, fontWeight: '800', color: colors.onSurface },
  account: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  message: { fontSize: 12, lineHeight: 18, color: colors.onSurfaceVariant },
  metrics: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  metricLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  metricValue: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
    marginRight: 6,
  },
  cleanCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    ...withContinuousRadius(RADIUS.sm),
  },
  cleanText: { flex: 1, fontSize: 13, fontWeight: '600', color: colors.onSurfaceVariant },
});
