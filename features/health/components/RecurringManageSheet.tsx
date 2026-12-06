import React, { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import BottomSheet from '../../../components/ui/BottomSheet';
import SheetHeader from '../../../components/ui/SheetHeader';
import { formatMoney } from '../../../utils/format';
import { formatRecurringCadence } from '../../../services/health/recurringCharges';
import {
  groupManagedRecurring,
  RECURRING_STATUS_LABEL,
  type ManagedRecurringCharge,
  type RecurringManageSummary,
} from '../../../services/health/recurringManage';
import type { RecurringManageStatus } from '../../../services/health/recurringPrefsService';
import { shortDate } from './healthFormat';

type Props = {
  visible: boolean;
  charges: ManagedRecurringCharge[];
  summary: RecurringManageSummary;
  onClose: () => void;
  onViewTransactions: (charge: ManagedRecurringCharge) => void;
  onSetStatus: (chargeId: string, status: RecurringManageStatus) => void;
};

const STATUS_ORDER: RecurringManageStatus[] = ['pending', 'confirmed', 'ignored', 'stopped'];

export default function RecurringManageSheet({
  visible,
  charges,
  summary,
  onClose,
  onViewTransactions,
  onSetStatus,
}: Props) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const insets = useSafeAreaInsets();
  const groups = useMemo(() => groupManagedRecurring(charges), [charges]);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <ModalBackdrop colors={colors}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="關閉固定支出管理" />
        <BottomSheet maxHeight="90%" style={styles.sheet} contentStyle={styles.sheetContent}>
          <SheetHeader
            title="固定支出管理"
            subtitle="狀態只存在本 App，不會修改 AndroMoney"
            onClose={onClose}
          />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>每月固定支出估算（已確認）</Text>
              <Text style={styles.summaryValue}>{formatMoney(summary.monthlyConfirmed)}</Text>
              <Text style={styles.summaryMeta}>
                年度約 {formatMoney(summary.annualConfirmed)}
                {summary.pendingCount > 0
                  ? ` · 待確認另約 ${formatMoney(summary.monthlyPending)}／月`
                  : ''}
              </Text>
            </View>

            {STATUS_ORDER.map((status) => {
              const list = groups[status];
              if (!list.length) return null;
              return (
                <View key={status} style={styles.section}>
                  <Text style={styles.sectionLabel}>
                    {RECURRING_STATUS_LABEL[status]}（{list.length}）
                  </Text>
                  {list.map((charge) => (
                    <View key={charge.id} style={styles.card}>
                      <Pressable
                        onPress={() => onViewTransactions(charge)}
                        accessibilityRole="button"
                        accessibilityLabel={`查看 ${charge.merchant} 歷次扣款`}
                      >
                        <View style={styles.cardTop}>
                          <Text style={styles.name} numberOfLines={1}>{charge.merchant}</Text>
                          <Text style={styles.amount}>{formatMoney(charge.amount)}</Text>
                        </View>
                        <Text style={styles.meta} numberOfLines={2}>
                          {charge.source === 'periodic' ? '週期' : '偵測'}
                          {' · '}
                          {formatRecurringCadence(charge)}
                          {' · 年約 '}
                          {formatMoney(charge.annualCost)}
                          {' · 下次 '}
                          {shortDate(charge.nextDate)}
                        </Text>
                        {charge.amountChanged && charge.previousAmount != null ? (
                          <Text style={styles.changeHint}>
                            金額變動：{formatMoney(charge.previousAmount)} → {formatMoney(charge.amount)}
                          </Text>
                        ) : null}
                      </Pressable>
                      <View style={styles.actions}>
                        {status !== 'confirmed' ? (
                          <ActionChip
                            label="確認"
                            onPress={() => onSetStatus(charge.id, 'confirmed')}
                            styles={styles}
                            colors={colors}
                          />
                        ) : null}
                        {status !== 'pending' ? (
                          <ActionChip
                            label="待確認"
                            onPress={() => onSetStatus(charge.id, 'pending')}
                            styles={styles}
                            colors={colors}
                          />
                        ) : null}
                        {status !== 'ignored' ? (
                          <ActionChip
                            label="忽略"
                            onPress={() => onSetStatus(charge.id, 'ignored')}
                            styles={styles}
                            colors={colors}
                          />
                        ) : null}
                        {status !== 'stopped' ? (
                          <ActionChip
                            label="已停止"
                            onPress={() => onSetStatus(charge.id, 'stopped')}
                            styles={styles}
                            colors={colors}
                          />
                        ) : null}
                      </View>
                    </View>
                  ))}
                </View>
              );
            })}

            {charges.length === 0 ? (
              <Text style={styles.empty}>尚無固定扣款候選</Text>
            ) : null}
          </ScrollView>
        </BottomSheet>
      </ModalBackdrop>
    </Modal>
  );
}

function ActionChip({
  label,
  onPress,
  styles,
  colors,
}: {
  label: string;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
  colors: AppColors;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.chip, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.chipText, { color: colors.primary }]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = (
  colors: AppColors,
  typography: ReturnType<typeof useAppTheme>['typography'],
) => StyleSheet.create({
  dismissArea: { flex: 1, width: '100%' },
  sheet: { backgroundColor: colors.surface },
  sheetContent: { flexShrink: 1 },
  scroll: { flexGrow: 0 },
  scrollContent: { paddingHorizontal: 20, paddingTop: 12 },
  summaryCard: {
    padding: 14,
    borderRadius: RADIUS.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    marginBottom: 14,
  },
  summaryTitle: { ...typography.bodySm, color: colors.textMuted },
  summaryValue: {
    ...typography.amountLg,
    color: colors.textPrimary,
    marginTop: 4,
  },
  summaryMeta: { ...typography.bodySm, color: colors.textMuted, marginTop: 4 },
  section: { marginBottom: 14 },
  sectionLabel: { ...typography.labelLarge, color: colors.textMuted, marginBottom: 8 },
  card: {
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surfaceContainer,
    marginBottom: 8,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, ...typography.body, fontWeight: '600', color: colors.textPrimary },
  amount: {
    ...typography.body,
    fontWeight: '700',
    color: colors.red,
    fontVariant: ['tabular-nums'],
  },
  meta: { ...typography.bodySm, color: colors.textMuted, marginTop: 4 },
  changeHint: { ...typography.bodySm, color: colors.yellow, marginTop: 4, fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    backgroundColor: colors.surface,
  },
  chipText: { ...typography.bodySm, fontWeight: '700' },
  empty: { ...typography.bodySm, color: colors.textMuted, paddingVertical: 12 },
});
