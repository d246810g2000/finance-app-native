import React, { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import BottomSheet from '../../../components/ui/BottomSheet';
import SheetHeader from '../../../components/ui/SheetHeader';

export type PickListItem = {
  id: string;
  title: string;
  subtitle?: string;
  trailing?: string;
  trailingColor?: string;
  badge?: string;
};

export type PickListSection = {
  key: string;
  label?: string;
  items: PickListItem[];
};

interface PickListSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  sections: PickListSection[];
  emptyText?: string;
  onClose: () => void;
  onSelect: (id: string) => void;
}

/** 通用清單底頁：先選一列，再打開 DetailModal。 */
export default function PickListSheet({
  visible,
  title,
  subtitle,
  sections,
  emptyText = '沒有可查看的項目',
  onClose,
  onSelect,
}: PickListSheetProps) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const insets = useSafeAreaInsets();
  const hasItems = sections.some((section) => section.items.length > 0);

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <ModalBackdrop colors={colors}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel={`關閉${title}`} />
        <BottomSheet maxHeight="88%" style={styles.sheet} contentStyle={styles.sheetContent}>
          <SheetHeader title={title} subtitle={subtitle} onClose={onClose} />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 16 }]}
            showsVerticalScrollIndicator={false}
          >
            {hasItems ? sections.map((section) => (
              section.items.length === 0 ? null : (
                <View key={section.key} style={styles.section}>
                  {section.label ? <Text style={styles.sectionLabel}>{section.label}</Text> : null}
                  {section.items.map((item) => (
                    <Pressable
                      key={item.id}
                      onPress={() => onSelect(item.id)}
                      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.title}${item.subtitle ? `，${item.subtitle}` : ''}${item.trailing ? `，${item.trailing}` : ''}`}
                    >
                      <View style={styles.rowText}>
                        <View style={styles.titleRow}>
                          <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
                          {item.badge ? <Text style={styles.badge}>{item.badge}</Text> : null}
                        </View>
                        {item.subtitle ? (
                          <Text style={styles.rowMeta} numberOfLines={2}>{item.subtitle}</Text>
                        ) : null}
                      </View>
                      {item.trailing ? (
                        <Text
                          style={[
                            styles.trailing,
                            item.trailingColor ? { color: item.trailingColor } : null,
                          ]}
                        >
                          {item.trailing}
                        </Text>
                      ) : null}
                      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                    </Pressable>
                  ))}
                </View>
              )
            )) : (
              <Text style={styles.empty}>{emptyText}</Text>
            )}
          </ScrollView>
        </BottomSheet>
      </ModalBackdrop>
    </Modal>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  section: { marginBottom: 12 },
  sectionLabel: {
    ...typography.labelLarge,
    color: colors.textMuted,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surfaceContainer,
    marginBottom: 6,
  },
  rowText: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowTitle: { ...typography.body, fontWeight: '600', color: colors.textPrimary, flexShrink: 1 },
  badge: {
    ...typography.bodySm,
    fontWeight: '700',
    color: colors.primary,
    flexShrink: 0,
  },
  rowMeta: { ...typography.bodySm, color: colors.textMuted, marginTop: 1 },
  trailing: {
    ...typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  empty: { ...typography.bodySm, color: colors.textMuted, paddingVertical: 12 },
  pressed: { opacity: 0.85 },
});
