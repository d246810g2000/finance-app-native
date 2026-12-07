import React, { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import BottomSheet from '../../../components/ui/BottomSheet';
import SheetHeader from '../../../components/ui/SheetHeader';
import type { DataQualityCenterItem, DataQualityCenterReport } from '../../../services/health/dataQualityCenter';
import type { DataQualityReviewStatus } from '../../../services/health/dataQualityPrefsService';

type Props = {
  visible: boolean;
  report: DataQualityCenterReport;
  onClose: () => void;
  onOpenItem: (item: DataQualityCenterItem) => void;
  onSetStatus: (itemId: string, status: DataQualityReviewStatus, fingerprint?: string) => void;
};

const STATUS_LABEL: Record<DataQualityReviewStatus, string> = {
  open: '待處理',
  reviewed: '已檢查',
  ignored: '已忽略',
};

export default function DataQualityManageSheet({
  visible,
  report,
  onClose,
  onOpenItem,
  onSetStatus,
}: Props) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const insets = useSafeAreaInsets();

  const openReview = useMemo(
    () => report.items.filter((item) => item.lane === 'review' && item.status === 'open'),
    [report.items],
  );
  const infoItems = useMemo(
    () => report.items.filter((item) => item.lane === 'info'),
    [report.items],
  );
  const closedReview = useMemo(
    () => report.items.filter((item) => item.lane === 'review' && item.status !== 'open'),
    [report.items],
  );

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <ModalBackdrop colors={colors}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="關閉資料品質中心" />
        <BottomSheet maxHeight="90%" style={styles.sheet} contentStyle={styles.sheetContent}>
          <SheetHeader
            title="資料品質中心"
            subtitle="複核狀態只存在本 App，請回 AndroMoney 修正帳務"
            onClose={onClose}
          />
          <ScrollView
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.summaryRow}>
              <SummaryChip label="待處理" value={String(report.openReviewCount)} styles={styles} emphasize />
              <SummaryChip label="已檢查" value={String(report.reviewedCount)} styles={styles} />
              <SummaryChip label="已忽略" value={String(report.ignoredCount)} styles={styles} />
              <SummaryChip label="資訊" value={String(report.infoCount)} styles={styles} />
            </View>

            <Section title={`待處理（${openReview.length}）`} styles={styles}>
              {openReview.length === 0 ? (
                <Text style={styles.empty}>目前沒有待複核項目</Text>
              ) : (
                openReview.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    styles={styles}
                    colors={colors}
                    onOpen={() => onOpenItem(item)}
                    onSetStatus={onSetStatus}
                  />
                ))
              )}
            </Section>

            <Section title={`資訊提示（${infoItems.length}）`} styles={styles}>
              {infoItems.length === 0 ? (
                <Text style={styles.empty}>沒有額外提示</Text>
              ) : (
                infoItems.map((item) => (
                  <View key={item.id} style={styles.card}>
                    <Text style={styles.title}>{item.title}</Text>
                    <Text style={styles.detail}>{item.count} 筆 · {item.detail}</Text>
                  </View>
                ))
              )}
            </Section>

            {closedReview.length > 0 ? (
              <Section title={`已處理（${closedReview.length}）`} styles={styles}>
                {closedReview.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    styles={styles}
                    colors={colors}
                    onOpen={() => onOpenItem(item)}
                    onSetStatus={onSetStatus}
                  />
                ))}
              </Section>
            ) : null}
          </ScrollView>
        </BottomSheet>
      </ModalBackdrop>
    </Modal>
  );
}

function SummaryChip({
  label,
  value,
  styles,
  emphasize,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
  emphasize?: boolean;
}) {
  return (
    <View style={[styles.summaryChip, emphasize && styles.summaryChipEmphasize]}>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function Section({
  title,
  styles,
  children,
}: {
  title: string;
  styles: ReturnType<typeof createStyles>;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>{title}</Text>
      {children}
    </View>
  );
}

function ItemCard({
  item,
  styles,
  colors,
  onOpen,
  onSetStatus,
}: {
  item: DataQualityCenterItem;
  styles: ReturnType<typeof createStyles>;
  colors: AppColors;
  onOpen: () => void;
  onSetStatus: (itemId: string, status: DataQualityReviewStatus, fingerprint?: string) => void;
}) {
  return (
    <View style={styles.card}>
      <Pressable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`查看 ${item.title}`}>
        <View style={styles.titleRow}>
          <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
          <Text style={styles.badge}>
            {item.staleReview ? '需再檢查' : STATUS_LABEL[item.status]}
          </Text>
        </View>
        <Text style={styles.detail} numberOfLines={3}>{item.detail}</Text>
        {item.count > 1 ? <Text style={styles.meta}>{item.count} 筆相關交易</Text> : null}
      </Pressable>
      <View style={styles.actions}>
        {item.status !== 'reviewed' ? (
          <Chip
            label="已檢查"
            onPress={() => onSetStatus(item.id, 'reviewed', item.fingerprint)}
            styles={styles}
            colors={colors}
          />
        ) : null}
        {item.status !== 'ignored' ? (
          <Chip
            label="忽略"
            onPress={() => onSetStatus(item.id, 'ignored', item.fingerprint)}
            styles={styles}
            colors={colors}
          />
        ) : null}
        {item.status !== 'open' ? (
          <Chip
            label="重開"
            onPress={() => onSetStatus(item.id, 'open', item.fingerprint)}
            styles={styles}
            colors={colors}
          />
        ) : null}
      </View>
    </View>
  );
}

function Chip({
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
  scrollContent: { paddingHorizontal: 20, paddingTop: 12 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  summaryChip: {
    minWidth: '22%',
    flexGrow: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    backgroundColor: colors.surfaceContainer,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    alignItems: 'center',
  },
  summaryChipEmphasize: {
    borderColor: colors.yellow,
  },
  summaryValue: { ...typography.amount, color: colors.textPrimary },
  summaryLabel: { ...typography.bodySm, color: colors.textMuted, marginTop: 2 },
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
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  title: { flex: 1, ...typography.body, fontWeight: '600', color: colors.textPrimary },
  badge: { ...typography.bodySm, fontWeight: '700', color: colors.primary },
  detail: { ...typography.bodySm, color: colors.textMuted, marginTop: 4 },
  meta: { ...typography.bodySm, color: colors.textMuted, marginTop: 2 },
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
  empty: { ...typography.bodySm, color: colors.textMuted, paddingVertical: 8 },
});
