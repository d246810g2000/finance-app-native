import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Modal, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import SheetHandle from '../../../components/ui/SheetHandle';
import { ReconSortOrder } from '../../../services/reconciliation/reconciliationService';

interface ReconciliationActionMenuProps {
  visible: boolean;
  onClose: () => void;
  bottomInset: number;
  sortOrder: ReconSortOrder;
  shouldReconcileAll: boolean;
  onToggleSort: () => void;
  onToggleAllReconcile: () => void;
  onOpenSettings: () => void;
}

export default function ReconciliationActionMenu({
  visible,
  onClose,
  bottomInset,
  sortOrder,
  shouldReconcileAll,
  onToggleSort,
  onToggleAllReconcile,
  onOpenSettings,
}: ReconciliationActionMenuProps) {
  const { colors, typography, isDark } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);

  const handleToggleSort = () => {
    onClose();
    onToggleSort();
  };

  const handleToggleAll = () => {
    onClose();
    onToggleAllReconcile();
  };

  const handleOpenSettings = () => {
    onClose();
    onOpenSettings();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <ModalBackdrop colors={colors} isDark={isDark}>
        <Pressable
          style={styles.menuDismissArea}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="關閉對帳選單"
        />
        <View style={[styles.menuSheet, { paddingBottom: bottomInset + 16 }]}>
          <SheetHandle />
          <View style={styles.menuHeader}>
            <View>
              <Text style={styles.menuTitle}>對帳選單</Text>
              <Text style={styles.menuSubtitle}>排序、批次與帳單設定</Text>
            </View>
            <Pressable
              style={styles.menuCloseBtn}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="關閉對帳選單"
            >
              <Ionicons name="close" size={21} color={colors.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.menuCard}>
            <Pressable
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
              onPress={handleToggleSort}
              accessibilityRole="button"
              accessibilityLabel={`日期排序，目前${sortOrder === 'asc' ? '遠到近' : '近到遠'}，點擊改為${sortOrder === 'asc' ? '近到遠' : '遠到近'}`}
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.primaryContainer }]}>
                <Ionicons name="swap-vertical-outline" size={20} color={colors.primary} />
              </View>
              <View style={styles.menuRowCopy}>
                <Text style={styles.menuRowTitle}>日期排序</Text>
                <Text style={styles.menuRowSubtitle}>
                  目前：{sortOrder === 'asc' ? '遠到近' : '近到遠'}
                </Text>
              </View>
              <Text style={styles.menuActionText}>
                改為{sortOrder === 'asc' ? '近到遠' : '遠到近'}
              </Text>
            </Pressable>

            <View style={styles.menuDivider} />

            <Pressable
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
              onPress={handleToggleAll}
              accessibilityRole="button"
              accessibilityLabel={shouldReconcileAll ? '全部對帳' : '取消全部對帳'}
            >
              <View
                style={[
                  styles.menuIcon,
                  {
                    backgroundColor: shouldReconcileAll
                      ? colors.greenLight
                      : colors.yellowLight,
                  },
                ]}
              >
                <Ionicons
                  name={shouldReconcileAll ? 'checkmark-done-outline' : 'refresh-outline'}
                  size={20}
                  color={shouldReconcileAll ? colors.green : colors.yellow}
                />
              </View>
              <View style={styles.menuRowCopy}>
                <Text style={styles.menuRowTitle}>
                  {shouldReconcileAll ? '全部對帳' : '取消全部對帳'}
                </Text>
                <Text style={styles.menuRowSubtitle}>
                  {shouldReconcileAll
                    ? '將本期所有記錄標記為已對帳'
                    : '將本期所有記錄恢復為未對帳'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>

            <View style={styles.menuDivider} />

            <Pressable
              style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
              onPress={handleOpenSettings}
              accessibilityRole="button"
              accessibilityLabel="帳單週期設定"
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.greenLight }]}>
                <Ionicons name="settings-outline" size={20} color={colors.green} />
              </View>
              <View style={styles.menuRowCopy}>
                <Text style={styles.menuRowTitle}>帳單週期設定</Text>
                <Text style={styles.menuRowSubtitle}>
                  調整結帳日與所屬群組
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>
      </ModalBackdrop>
    </Modal>
  );
}

const createStyles = (
  colors: AppColors,
  typography: ReturnType<typeof useAppTheme>['typography']
) => StyleSheet.create({
  menuDismissArea: { flex: 1, width: '100%' },
  menuSheet: {
    backgroundColor: colors.surface,
    ...withContinuousRadius(RADIUS.sheet),
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingHorizontal: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    borderBottomWidth: 0,
  },
  menuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  menuTitle: { ...typography.h3, color: colors.textPrimary },
  menuSubtitle: { ...typography.caption, color: colors.textMuted, marginTop: 3 },
  menuCloseBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  menuCard: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    overflow: 'hidden',
  },
  menuRow: {
    minHeight: 70,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  menuRowCopy: { flex: 1, minWidth: 0, marginRight: 8 },
  menuRowTitle: { ...typography.body, color: colors.textPrimary, fontWeight: '700' },
  menuRowSubtitle: { ...typography.caption, color: colors.textMuted, marginTop: 3 },
  menuActionText: { ...typography.caption, color: colors.primary, fontWeight: '700' },
  menuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginLeft: 66,
  },
  pressed: { opacity: 0.72 },
});