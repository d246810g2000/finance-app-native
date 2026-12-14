import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import {
  StockNoteIssue,
  StockNoteIssueReason,
} from '../../../services/investment/stockTradeService';
import { formatDate, formatMoney } from '../investmentFormat';

const REASON_LABELS: Record<StockNoteIssueReason, string> = {
  missing_note: '缺整段備註',
  missing_name: '缺股票名稱',
  missing_buy_price: '缺買入價',
  missing_sell_prices: '缺 成本->賣出價',
  missing_shares: '缺股數',
  missing_dividend_per_share: '缺每股股利',
  unparsed_line: '備註格式無法解析',
  amount_mismatch: '價格×股數與金額不一致',
  unknown_currency: '幣別無匯率，未計入',
  unsupported_corporate_action: '分割／減資／增資需手動確認',
  corporate_action: '公司配股待確認',
};

const SIDE_LABELS: Record<string, string> = {
  buy: '買入',
  sell: '賣出',
  dividend: '股息',
  corporate_action: '配股',
  fee: '手續費',
  cash: '投資入帳',
};

interface IssueCardProps {
  issue: StockNoteIssue;
}

export default function IssueCard({ issue }: IssueCardProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.issueCard}>
      <View style={styles.issueHeader}>
        <View style={[
          styles.sideBadge,
          issue.side === 'sell'
            ? styles.sellBadge
            : issue.side === 'dividend'
              ? styles.dividendBadge
              : styles.buyBadge,
        ]}>
          <Text style={styles.sideBadgeText}>{SIDE_LABELS[issue.side] || '待確認'}</Text>
        </View>
        <Text style={styles.issueDate}>{formatDate(issue.date)}</Text>
        <Text style={styles.issueAmount}>{formatMoney(issue.amount)}</Text>
      </View>

      <Text style={styles.issueAccount} numberOfLines={1}>{issue.account}</Text>
      <View style={styles.reasonWrap}>
        {issue.reasons.map(reason => (
          <View
            key={reason}
            style={[styles.reasonBadge, { backgroundColor: colors.redLight }]}
          >
            <Text style={[styles.reasonText, { color: colors.red }]}>{REASON_LABELS[reason]}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.issueNote} numberOfLines={4}>
        {issue.note || '目前備註：(空)'}
      </Text>
      <View style={[styles.exampleBox, { borderColor: colors.outlineVariant }]}>
        <Text style={styles.exampleText}>建議格式：{issue.expectedFormat}</Text>
      </View>
    </View>
  );
}

export function IssuesAllClearCard() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={[styles.cleanCard, { backgroundColor: colors.greenLight }]}>
      <Ionicons name="checkmark-circle" size={18} color={colors.green} />
      <Text style={[styles.cleanText, { color: colors.green }]}>目前買賣備註都可解析</Text>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  issueCard: {
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    ...withContinuousRadius(RADIUS.sm),
    padding: 12,
    marginBottom: 10,
    gap: 8,
  },
  issueHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sideBadge: { paddingHorizontal: 8, paddingVertical: 3, ...withContinuousRadius(RADIUS.full) },
  buyBadge: { backgroundColor: colors.primaryContainer },
  sellBadge: { backgroundColor: colors.greenLight },
  dividendBadge: { backgroundColor: colors.yellowLight },
  sideBadgeText: { fontSize: 11, fontWeight: '800', color: colors.onSurface },
  issueDate: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  issueAmount: {
    fontSize: 13,
    fontWeight: '800',
    color: colors.onSurface,
    fontVariant: ['tabular-nums'],
  },
  issueAccount: { fontSize: 12, color: colors.onSurfaceVariant },
  reasonWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reasonBadge: { paddingHorizontal: 8, paddingVertical: 4, ...withContinuousRadius(RADIUS.full) },
  reasonText: { fontSize: 11, fontWeight: '700' },
  issueNote: {
    fontSize: 12,
    lineHeight: 18,
    color: colors.onSurfaceVariant,
    backgroundColor: colors.surfaceVariant,
    padding: 8,
    ...withContinuousRadius(RADIUS.xs),
  },
  exampleBox: { borderWidth: StyleSheet.hairlineWidth, padding: 8, ...withContinuousRadius(RADIUS.xs) },
  exampleText: { fontSize: 12, fontWeight: '600', color: colors.onSurfaceVariant },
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