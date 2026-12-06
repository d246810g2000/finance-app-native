import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, SHADOWS } from '../../../theme';
import { formatMoney } from '../../../utils/format';
import type { GoalProgress } from '../../../services/goals/goalsTypes';
import { GOAL_KIND_LABEL } from '../../../services/goals/goalsTypes';

type Props = {
  progressList: GoalProgress[];
  onPress: () => void;
};

export default function GoalsCard({ progressList, onPress }: Props) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const top = progressList.slice(0, 2);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="財務目標"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="flag-outline" size={18} color={colors.primary} />
          <Text style={styles.title}>財務目標</Text>
        </View>
        <Text style={styles.action}>{progressList.length ? '管理' : '新增'}</Text>
      </View>

      {top.length === 0 ? (
        <Text style={styles.empty}>設定緊急金、旅遊基金等目標，追蹤進度與建議每月存款</Text>
      ) : (
        top.map((item) => (
          <View key={item.goal.id} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.name} numberOfLines={1}>{item.goal.name}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {GOAL_KIND_LABEL[item.goal.kind]}
                {' · '}
                {formatMoney(item.goal.currentAmount)}
                {' / '}
                {formatMoney(item.goal.targetAmount)}
                {item.suggestedMonthly != null
                  ? ` · 建議 ${formatMoney(item.suggestedMonthly)}／月`
                  : ''}
              </Text>
            </View>
            <Text style={styles.pct}>{Math.round(item.progressPct * 100)}%</Text>
          </View>
        ))
      )}
      {progressList.length > 2 ? (
        <Text style={styles.more}>另有 {progressList.length - 2} 個目標</Text>
      ) : null}
    </Pressable>
  );
}

function createStyles(colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) {
  return StyleSheet.create({
    card: {
      marginHorizontal: 16,
      marginTop: 16,
      padding: 16,
      borderRadius: RADIUS.lg,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.outlineVariant,
      ...SHADOWS.sm,
    },
    pressed: { opacity: 0.92 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    title: { ...typography.body, fontWeight: '800', color: colors.textPrimary },
    action: { ...typography.caption, color: colors.primary, fontWeight: '700' },
    empty: { ...typography.bodySm, color: colors.textSecondary, lineHeight: 20 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.outlineVariant,
    },
    rowText: { flex: 1, paddingRight: 8 },
    name: { ...typography.body, fontWeight: '700', color: colors.textPrimary },
    meta: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
    pct: { ...typography.body, fontWeight: '800', color: colors.primary },
    more: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  });
}
