import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SectionHeader from '../../../components/ui/SectionHeader';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { formatMoney } from '../investmentFormat';

interface InvestmentDataStatusSectionProps {
  integrityItemCount: number;
  integrityErrorCount: number;
  integrityWarningCount: number;
  integrityInfoCount: number;
  onOpenIntegrity: () => void;
  noteIssueCount: number;
  qualityIssueCount: number;
  syncFailureCount: number;
  feeTotal: number;
  corporateActionCount: number;
  lastSyncLabel: string;
  quoteDateLabel?: string;
  onOpenIssues: () => void;
  onOpenQualityIssues: () => void;
  onOpenSyncErrors: () => void;
}

interface StatusChip {
  key: string;
  label: string;
  color: string;
  background: string;
  onPress: () => void;
}

export default function InvestmentDataStatusSection({
  integrityItemCount,
  integrityErrorCount,
  integrityWarningCount,
  integrityInfoCount,
  onOpenIntegrity,
  noteIssueCount,
  qualityIssueCount,
  syncFailureCount,
  feeTotal,
  corporateActionCount,
  lastSyncLabel,
  quoteDateLabel,
  onOpenIssues,
  onOpenQualityIssues,
  onOpenSyncErrors,
}: InvestmentDataStatusSectionProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const chips: StatusChip[] = [
    {
      key: 'quality',
      label: `配對異常 ${qualityIssueCount}`,
      color: colors.red,
      background: colors.redLight,
      onPress: onOpenQualityIssues,
    },
    {
      key: 'notes',
      label: `待補備註 ${noteIssueCount}`,
      color: colors.red,
      background: colors.redLight,
      onPress: onOpenIssues,
    },
    {
      key: 'sync',
      label: `同步失敗 ${syncFailureCount}`,
      color: colors.yellow,
      background: colors.yellowLight,
      onPress: onOpenSyncErrors,
    },
  ].filter(chip => (
    (chip.key === 'quality' && qualityIssueCount > 0)
    || (chip.key === 'notes' && noteIssueCount > 0)
    || (chip.key === 'sync' && syncFailureCount > 0)
  ));

  const summaryText = `${integrityErrorCount} 錯誤 · ${integrityWarningCount} 警告 · ${integrityInfoCount} 提示`;

  const quoteNote = quoteDateLabel
    ? `今日損益以 ${quoteDateLabel} 收盤計算。`
    : '';
  const costNote = [
    '損益以 FIFO 成本與 FinMind 日收盤計算。',
    feeTotal > 0 ? `已計入可配對手續費與證交稅 ${formatMoney(feeTotal)}。` : '',
    corporateActionCount > 0 ? `配股調整 ${corporateActionCount} 筆已計入持股。` : '',
  ].filter(Boolean).join('');

  return (
    <View style={styles.section}>
      <SectionHeader title="資料狀態" accent={colors.yellow} />
      {integrityItemCount === 0 && syncFailureCount === 0 ? (
        <View style={[styles.statusOk, { backgroundColor: colors.greenLight }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.green} />
          <Text style={[styles.statusOkText, { color: colors.green }]}>
            備註、配對與收盤價正常
            {lastSyncLabel !== '尚未同步' ? ` · 同步 ${lastSyncLabel}` : ''}
          </Text>
        </View>
      ) : (
        <View style={styles.statusStack}>
          {integrityItemCount > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.integrityCard, pressed && styles.pressed]}
              onPress={onOpenIntegrity}
              accessibilityRole="button"
              accessibilityLabel={`資料完整性中心 ${summaryText}，查看每項原因與下一步`}
            >
              <View style={styles.integrityCardMain}>
                <Text style={styles.integrityCardTitle}>資料完整性中心</Text>
                <Text style={styles.integrityCardSub}>{summaryText}</Text>
              </View>
              <Text style={styles.integrityCardCount}>{integrityItemCount} 項</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
          {chips.length > 0 ? (
            <View style={styles.chipsRow}>
              {chips.map(chip => (
                <Pressable
                  key={chip.key}
                  onPress={chip.onPress}
                  style={({ pressed }) => [
                    styles.chip,
                    { backgroundColor: chip.background },
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${chip.label}，查看明細`}
                >
                  <Text style={[styles.chipText, { color: chip.color }]}>{chip.label}</Text>
                  <Ionicons name="chevron-forward" size={12} color={chip.color} />
                </Pressable>
              ))}
            </View>
          ) : null}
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
  statusStack: { gap: 8 },
  integrityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 52,
    ...withContinuousRadius(RADIUS.sm),
  },
  integrityCardMain: { flex: 1, minWidth: 0 },
  integrityCardTitle: { fontSize: 14, fontWeight: '700', color: colors.onSurface },
  integrityCardSub: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
    color: colors.onSurfaceVariant,
  },
  integrityCardCount: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.onSurfaceVariant,
    fontVariant: ['tabular-nums'],
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: RADIUS.sm,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  pressed: { opacity: 0.85 },
  dataNote: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 17,
    color: colors.textMuted,
  },
});
