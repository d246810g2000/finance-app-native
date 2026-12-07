import React, { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import BottomSheet from '../../../components/ui/BottomSheet';
import SheetHeader from '../../../components/ui/SheetHeader';
import type { MetricExplanation } from '../../../services/health/metricExplain';

type Props = {
  visible: boolean;
  explanation: MetricExplanation | null;
  onClose: () => void;
  onViewRecords?: () => void;
};

export default function MetricDetailSheet({
  visible,
  explanation,
  onClose,
  onViewRecords,
}: Props) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const insets = useSafeAreaInsets();

  if (!explanation) return null;

  const canDrill = Boolean(explanation.hasDrilldown && onViewRecords);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <ModalBackdrop colors={colors}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="關閉指標說明" />
        <BottomSheet maxHeight="85%" style={styles.sheet} contentStyle={styles.sheetContent}>
          <SheetHeader
            title={explanation.label}
            subtitle="這支數字怎麼來的"
            onClose={onClose}
          />
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.value}>{explanation.displayValue}</Text>

            <Row label="期間" value={explanation.periodLabel} styles={styles} />
            <Row label="口徑" value={explanation.scopeLabel} styles={styles} />
            <Row label="公式" value={explanation.formula} styles={styles} multiline />
            <Row
              label="來源筆數"
              value={
                explanation.sourceCount == null
                  ? '未提供'
                  : explanation.sourceCount === 0
                    ? '0 筆'
                    : `${explanation.sourceCount} 筆`
              }
              styles={styles}
            />

            {explanation.exclusions.length > 0 ? (
              <View style={styles.block}>
                <Text style={styles.blockTitle}>排除條件</Text>
                {explanation.exclusions.map((line) => (
                  <Text key={line} style={styles.bullet}>• {line}</Text>
                ))}
              </View>
            ) : null}

            {explanation.notes.length > 0 ? (
              <View style={styles.block}>
                <Text style={styles.blockTitle}>補充</Text>
                {explanation.notes.map((line) => (
                  <Text key={line} style={styles.bullet}>• {line}</Text>
                ))}
              </View>
            ) : null}

            {canDrill ? (
              <Pressable
                onPress={onViewRecords}
                style={styles.primaryBtn}
                accessibilityRole="button"
                accessibilityLabel="查看明細"
              >
                <Text style={styles.primaryBtnText}>查看明細</Text>
              </Pressable>
            ) : (
              <Text style={styles.footerHint}>此指標以彙總為主，沒有單筆明細列表</Text>
            )}
          </ScrollView>
        </BottomSheet>
      </ModalBackdrop>
    </Modal>
  );
}

function Row({
  label,
  value,
  styles,
  multiline,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
  multiline?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, multiline && styles.rowValueMulti]}>{value}</Text>
    </View>
  );
}

function createStyles(colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) {
  return StyleSheet.create({
    dismissArea: { flex: 1 },
    sheet: { width: '100%' },
    sheetContent: { paddingTop: 0 },
    scrollContent: { paddingHorizontal: 16, paddingTop: 4 },
    value: {
      ...typography.amountLg,
      fontWeight: '800',
      color: colors.primary,
      marginBottom: 16,
    },
    row: {
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.outlineVariant,
    },
    rowLabel: { ...typography.caption, color: colors.textMuted, marginBottom: 4, fontWeight: '700' },
    rowValue: { ...typography.body, color: colors.textPrimary },
    rowValueMulti: { lineHeight: 22 },
    block: { marginTop: 16 },
    blockTitle: { ...typography.caption, color: colors.textMuted, fontWeight: '700', marginBottom: 6 },
    bullet: { ...typography.bodySm, color: colors.textSecondary, lineHeight: 20, marginBottom: 4 },
    primaryBtn: {
      marginTop: 20,
      backgroundColor: colors.primary,
      borderRadius: RADIUS.md,
      paddingVertical: 12,
      alignItems: 'center',
    },
    primaryBtnText: { ...typography.body, fontWeight: '700', color: colors.onPrimary },
    footerHint: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 16,
      textAlign: 'center',
    },
  });
}
