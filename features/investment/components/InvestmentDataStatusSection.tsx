import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import SectionHeader from '../../../components/ui/SectionHeader';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';

interface InvestmentDataStatusSectionProps {
  issueCount: number;
  missingPriceCount: number;
  lastSyncLabel: string;
  onOpenIssues: () => void;
  onOpenMissingPrices: () => void;
}

export default function InvestmentDataStatusSection({
  issueCount,
  missingPriceCount,
  lastSyncLabel,
  onOpenIssues,
  onOpenMissingPrices,
}: InvestmentDataStatusSectionProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.section}>
      <SectionHeader title="資料狀態" accent={colors.yellow} />
      {issueCount === 0 && missingPriceCount === 0 ? (
        <View style={[styles.statusOk, { backgroundColor: colors.greenLight }]}>
          <Ionicons name="checkmark-circle" size={16} color={colors.green} />
          <Text style={[styles.statusOkText, { color: colors.green }]}>
            備註與收盤價正常
            {lastSyncLabel !== '尚未同步' ? ` · 同步 ${lastSyncLabel}` : ''}
          </Text>
        </View>
      ) : (
        <View style={styles.statusRows}>
          {issueCount > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.statusRow, pressed && styles.summaryTilePressed]}
              onPress={onOpenIssues}
              accessibilityRole="button"
            >
              <View>
                <Text style={styles.statusRowTitle}>待補備註</Text>
                <Text style={styles.statusRowSub}>備註無法解析或金額不符</Text>
              </View>
              <Text style={[styles.statusRowValue, { color: colors.red }]}>
                {issueCount}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
          {missingPriceCount > 0 ? (
            <Pressable
              style={({ pressed }) => [styles.statusRow, pressed && styles.summaryTilePressed]}
              onPress={onOpenMissingPrices}
              accessibilityRole="button"
            >
              <View>
                <Text style={styles.statusRowTitle}>缺收盤價</Text>
                <Text style={styles.statusRowSub}>點擊查看明細</Text>
              </View>
              <Text style={[styles.statusRowValue, { color: colors.yellow }]}>
                {missingPriceCount}
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      )}
      <Text style={styles.dataNote}>
        損益以備註成本與 FinMind 日收盤計算；未含手續費、稅負與除權息還原。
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