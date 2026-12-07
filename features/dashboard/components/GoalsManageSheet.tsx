import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import BottomSheet from '../../../components/ui/BottomSheet';
import SheetHeader from '../../../components/ui/SheetHeader';
import { formatMoney } from '../../../utils/format';
import { createGoalId, isValidGoalDateYmd } from '../../../services/goals/goalsService';
import {
  GOAL_KIND_LABEL,
  type FinancialGoal,
  type FinancialGoalKind,
  type GoalProgress,
} from '../../../services/goals/goalsTypes';

type Props = {
  visible: boolean;
  progressList: GoalProgress[];
  onClose: () => void;
  onUpsert: (goal: FinancialGoal) => void;
  onRemove: (goalId: string) => void;
};

const KIND_OPTIONS: FinancialGoalKind[] = [
  'emergency',
  'travel',
  'annual_savings',
  'purchase',
  'investment',
  'custom',
];

export default function GoalsManageSheet({
  visible,
  progressList,
  onClose,
  onUpsert,
  onRemove,
}: Props) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const insets = useSafeAreaInsets();
  const [draftKind, setDraftKind] = useState<FinancialGoalKind>('emergency');
  const [draftName, setDraftName] = useState('');
  const [draftTarget, setDraftTarget] = useState('');
  const [draftCurrent, setDraftCurrent] = useState('0');
  const [draftDate, setDraftDate] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const resetDraft = () => {
    setEditingId(null);
    setDraftKind('emergency');
    setDraftName('');
    setDraftTarget('');
    setDraftCurrent('0');
    setDraftDate('');
  };

  const startEdit = (goal: FinancialGoal) => {
    setEditingId(goal.id);
    setDraftKind(goal.kind);
    setDraftName(goal.name);
    setDraftTarget(String(goal.targetAmount));
    setDraftCurrent(String(goal.currentAmount));
    setDraftDate(goal.targetDateYmd ?? '');
  };

  const submit = () => {
    const name = draftName.trim() || GOAL_KIND_LABEL[draftKind];
    const targetAmount = Number(draftTarget.replace(/,/g, ''));
    const currentAmount = Number(draftCurrent.replace(/,/g, '') || '0');
    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
      Alert.alert('請輸入目標金額');
      return;
    }
    if (!Number.isFinite(currentAmount) || currentAmount < 0) {
      Alert.alert('目前累積金額無效');
      return;
    }
    const ymd = draftDate.replace(/\D/g, '').slice(0, 8);
    if (ymd && !isValidGoalDateYmd(ymd)) {
      Alert.alert('目標日無效', '請輸入真實日期，例如 20261231');
      return;
    }
    const now = new Date().toISOString();
    onUpsert({
      id: editingId ?? createGoalId(),
      kind: draftKind,
      name,
      targetAmount: Math.round(targetAmount),
      currentAmount: Math.round(currentAmount),
      targetDateYmd: ymd.length === 8 ? ymd : null,
      createdAt: progressList.find((p) => p.goal.id === editingId)?.goal.createdAt ?? now,
      updatedAt: now,
    });
    resetDraft();
  };

  const confirmRemove = (goal: FinancialGoal) => {
    Alert.alert('刪除目標', `確定刪除「${goal.name}」？`, [
      { text: '取消', style: 'cancel' },
      { text: '刪除', style: 'destructive', onPress: () => onRemove(goal.id) },
    ]);
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <ModalBackdrop colors={colors}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="關閉財務目標" />
        <BottomSheet maxHeight="92%" style={styles.sheet} contentStyle={styles.sheetContent}>
          <SheetHeader
            title="財務目標"
            subtitle="進度由你維護；不會改 AndroMoney 帳本"
            onClose={onClose}
          />
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.sectionLabel}>{editingId ? '編輯目標' : '新增目標'}</Text>
            <View style={styles.kindRow}>
              {KIND_OPTIONS.map((kind) => (
                <Pressable
                  key={kind}
                  onPress={() => {
                    setDraftKind(kind);
                    if (!draftName.trim() || KIND_OPTIONS.some((k) => draftName === GOAL_KIND_LABEL[k])) {
                      setDraftName(GOAL_KIND_LABEL[kind]);
                    }
                  }}
                  style={[styles.kindChip, draftKind === kind && styles.kindChipActive]}
                >
                  <Text style={[styles.kindChipText, draftKind === kind && styles.kindChipTextActive]}>
                    {GOAL_KIND_LABEL[kind]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Field label="名稱" styles={styles}>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                placeholder={GOAL_KIND_LABEL[draftKind]}
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
            </Field>
            <Field label="目標金額（TWD）" styles={styles}>
              <TextInput
                value={draftTarget}
                onChangeText={setDraftTarget}
                keyboardType="number-pad"
                placeholder="例如 100000"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
            </Field>
            <Field label="目前已累積" styles={styles}>
              <TextInput
                value={draftCurrent}
                onChangeText={setDraftCurrent}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
              />
            </Field>
            <Field label="目標日（可選，YYYYMMDD）" styles={styles}>
              <TextInput
                value={draftDate}
                onChangeText={setDraftDate}
                keyboardType="number-pad"
                placeholder="20261231"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                maxLength={8}
              />
            </Field>

            <View style={styles.formActions}>
              {editingId ? (
                <Pressable onPress={resetDraft} style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>取消編輯</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={submit} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>{editingId ? '儲存' : '新增'}</Text>
              </Pressable>
            </View>

            <Text style={[styles.sectionLabel, { marginTop: 20 }]}>
              既有目標（{progressList.length}）
            </Text>
            {progressList.length === 0 ? (
              <Text style={styles.empty}>尚無目標</Text>
            ) : (
              progressList.map((item) => (
                <View key={item.goal.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.cardName} numberOfLines={1}>{item.goal.name}</Text>
                    <Text style={styles.cardPct}>{Math.round(item.progressPct * 100)}%</Text>
                  </View>
                  <Text style={styles.cardMeta}>
                    {GOAL_KIND_LABEL[item.goal.kind]}
                    {' · '}
                    {formatMoney(item.goal.currentAmount)}
                    {' / '}
                    {formatMoney(item.goal.targetAmount)}
                  </Text>
                  {item.overdue ? (
                    <Text style={[styles.cardHint, { color: colors.red }]}>
                      已到期 · 尚餘 {formatMoney(item.remaining)}
                    </Text>
                  ) : item.suggestedMonthly != null ? (
                    <Text style={styles.cardHint}>
                      距目標日約 {item.monthsLeft} 個月 · 建議每月 {formatMoney(item.suggestedMonthly)}
                    </Text>
                  ) : (
                    <Text style={styles.cardHint}>尚餘 {formatMoney(item.remaining)}</Text>
                  )}
                  <View style={styles.cardActions}>
                    <Pressable onPress={() => startEdit(item.goal)} style={styles.miniBtn}>
                      <Text style={styles.miniBtnText}>編輯</Text>
                    </Pressable>
                    <Pressable onPress={() => confirmRemove(item.goal)} style={styles.miniBtnDanger}>
                      <Text style={styles.miniBtnDangerText}>刪除</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </BottomSheet>
      </ModalBackdrop>
    </Modal>
  );
}

function Field({
  label,
  styles,
  children,
}: {
  label: string;
  styles: ReturnType<typeof createStyles>;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

function createStyles(colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) {
  return StyleSheet.create({
    dismissArea: { flex: 1 },
    sheet: { width: '100%' },
    sheetContent: { paddingTop: 0 },
    scrollContent: { paddingHorizontal: 16, paddingTop: 8 },
    sectionLabel: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.textMuted,
      marginBottom: 8,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    kindRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    kindChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: colors.surfaceVariant,
    },
    kindChipActive: { backgroundColor: colors.primaryContainer },
    kindChipText: { ...typography.caption, color: colors.textSecondary, fontWeight: '600' },
    kindChipTextActive: { color: colors.onPrimaryContainer },
    field: { marginBottom: 10 },
    fieldLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4 },
    input: {
      ...typography.body,
      color: colors.textPrimary,
      backgroundColor: colors.surfaceVariant,
      borderRadius: RADIUS.md,
      paddingHorizontal: 12,
      paddingVertical: 10,
    },
    formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
    },
    primaryBtnText: { ...typography.body, color: colors.onPrimary, fontWeight: '700' },
    secondaryBtn: {
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
      backgroundColor: colors.surfaceVariant,
    },
    secondaryBtnText: { ...typography.body, color: colors.textSecondary, fontWeight: '600' },
    empty: { ...typography.bodySm, color: colors.textMuted },
    card: {
      padding: 12,
      borderRadius: RADIUS.md,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.outlineVariant,
      marginBottom: 10,
    },
    cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardName: { ...typography.body, fontWeight: '700', color: colors.textPrimary, flex: 1, paddingRight: 8 },
    cardPct: { ...typography.body, fontWeight: '800', color: colors.primary },
    cardMeta: { ...typography.caption, color: colors.textSecondary, marginTop: 4 },
    cardHint: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
    cardActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
    miniBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.sm,
      backgroundColor: colors.primaryContainer,
    },
    miniBtnText: { ...typography.caption, fontWeight: '700', color: colors.onPrimaryContainer },
    miniBtnDanger: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.sm,
      backgroundColor: colors.errorContainer,
    },
    miniBtnDangerText: { ...typography.caption, fontWeight: '700', color: colors.red },
  });
}
