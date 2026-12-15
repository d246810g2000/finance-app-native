import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SectionHeader from '../../../components/ui/SectionHeader';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { formatMoney } from '../investmentFormat';

interface InvestmentDataStatusSectionProps {
  integrityItemCount?: number;
  integrityErrorCount?: number;
  integrityWarningCount?: number;
  integrityInfoCount?: number;
  onOpenIntegrity?: () => void;
  noteIssueCount: number;
  qualityIssueCount: number;
  missingPriceCount: number;
  stalePriceCount: number;
  syncFailureCount: number;
  feeTotal?: number;
  corporateActionCount?: number;
  unmatchedFeeCount?: number;
  unmatchedFeeTotal?: number;
  lastSyncLabel: string;
  quoteDateLabel?: string;
  onOpenIssues: () => void;
  onOpenQualityIssues: () => void;
  onOpenMissingPrices: () => void;
  onOpenStalePrices: () => void;
  onOpenSyncErrors: () => void;
  onOpenUnmatchedFees: () => void;
}

interface StatusRow {
  key: string;
  title: string;
  subtitle: string;
  count: number;
  color: string;
  onPress: () => void;
}

export default function InvestmentDataStatusSection({
  integrityItemCount = 0,
  integrityErrorCount = 0,
  integrityWarningCount = 0,
  integrityInfoCount = 0,
  onOpenIntegrity,
  noteIssueCount,
  qualityIssueCount,
  missingPriceCount,
  stalePriceCount,
  syncFailureCount,
  feeTotal = 0,
  corporateActionCount = 0,
  unmatchedFeeCount = 0,
  unmatchedFeeTotal = 0,
  lastSyncLabel,
  quoteDateLabel,
  onOpenIssues,
  onOpenQualityIssues,
  onOpenMissingPrices,
  onOpenStalePrices,
  onOpenSyncErrors,
  onOpenUnmatchedFees,
}: InvestmentDataStatusSectionProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const rows: StatusRow[] = [
    {
      key: 'integrity',
      title: '完整性中心',
      subtitle: `${integrityErrorCount} 錯誤 · ${integrityWarningCount} 警告 · ${integrityInfoCount} 提示，可追溯原始帳務紀錄`,
      count: integrityItemCount,
      color: integrityErrorCount > 0 ? colors.red : colors.yellow,
      onPress: onOpenIntegrity || (() => {}),
    },
    {
      key: 'quality',
      title: '配對異常',
      subtitle: '超額賣出、成本或股息金額與備註不一致',
      count: qualityIssueCount,
      color: colors.red,
      onPress: onOpenQualityIssues,
    },
    {
      key: 'notes',
      title: '待補備註',
      subtitle: '備註無法解析或金額不符',
      count: noteIssueCount,
      color: colors.red,
      onPress: onOpenIssues,
    },
    {
      key: 'fees',
      title: '未配對手續費',
      subtitle: unmatchedFeeTotal > 0
        ? `${formatMoney(unmatchedFeeTotal)} 無同日同備註交易，未計入損益`
        : '無同日同備註交易，未計入損益',
      count: unmatchedFeeCount,
      color: colors.yellow,
      onPress: onOpenUnmatchedFees,
    },
    {
      key: 'missing',
      title: '缺收盤價',
      subtitle: '以成本計入市值，未計入損益',
      count: missingPriceCount,
      color: colors.yellow,
      onPress: onOpenMissingPrices,
    },
    {
      key: 'stale',
      title: '報價過期',
      subtitle: '仍以最近收盤估算市值與損益',
      count: stalePriceCount,
      color: colors.yellow,
      onPress: onOpenStalePrices,
    },
    {
      key: 'sync',
      title: '同步失敗',
      subtitle: '最近同步未取得報價，返回頁面或下拉可重試',
      count: syncFailureCount,
      color: colors.yellow,
      onPress: onOpenSyncErrors,
    },
  ].filter(row => row.count > 0);

  const quoteNote = quoteDateLabel
    ? `今日損益以 ${quoteDateLabel} 收盤計算。`
    : '';
  const costNote = [
    '損益以 FIFO 成本與 FinMind 日收盤計算。',
    feeTotal > 0 ? `已計入可配對手續費與證交稅 ${formatMoney(feeTotal)}。` : '',
    corporateActionCount > 0 ? `配股調整 ${corporateActionCount} 筆已計入持股。` : '',
    '價格未做除權息還原。',
  ].filter(Boolean).join('');

  return (
    <View style={styles.section}>
      <SectionHeader title="資料狀態" accent={colors.yellow} />
      {rows.length === 0 ? (
        <View style={[styles.statusOk, { backgroundColor: colors.greenLight }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.green} />
          <Text style={[styles.statusOkText, { color: colors.green }]}>
            備註、配對與收盤價正常
            {lastSyncLabel !== '尚未同步' ? ` · 同步 ${lastSyncLabel}` : ''}
          </Text>
        </View>
      ) : (
        <View style={styles.statusRows}>
          {rows.map(row => (
            <Pressable
              key={row.key}
              style={({ pressed }) => [styles.statusRow, pressed && styles.summaryTilePressed]}
              onPress={row.onPress}
              accessibilityRole="button"
              accessibilityLabel={`${row.title} ${row.count}，${row.subtitle}`}
            >
              <View style={styles.statusRowMain}>
                <Text style={styles.statusRowTitle}>{row.title}</Text>
                <Text style={styles.statusRowSub}>{row.subtitle}</Text>
              </View>
              <Text style={[styles.statusRowValue, { color: row.color }]}>
                {row.count}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          ))}
        </View>
      )}
      <Text style={styles.dataNote}>
        {quoteNote ? `${quoteNote}\n` : ''}
        {costNote}
      </Text>
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  section: { marginTop: 14 },
  statusOk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    ...withContinuousRadius(RADIUS.sm),
  },
  statusOkText: { flex: 1, fontSize: 13, fontWeight: '700' },
  statusRows: { gap: 8 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    paddingHorizontal: 12,
    paddingVertical: 12,
    ...withContinuousRadius(RADIUS.sm),
  },
  statusRowMain: { flex: 1, minWidth: 0 },
  statusRowTitle: { fontSize: 14, fontWeight: '700', color: colors.onSurface },
  statusRowSub: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  statusRowValue: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'] },
  summaryTilePressed: { opacity: 0.88 },
  dataNote: {
    marginTop: 8,
    fontSize: 11,
    lineHeight: 16,
    color: colors.textMuted,
  },
});
