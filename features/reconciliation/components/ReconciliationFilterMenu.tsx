import React, { useMemo } from 'react';
import {
  View, Text, StyleSheet, Modal, Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';

export type ReconStatusFilter = 'all' | 'open' | 'done';

export interface ReconFilterCounts {
  all: number;
  open: number;
  done: number;
  byCard: Record<string, number>;
}

interface ReconciliationFilterMenuProps {
  visible: boolean;
  onClose: () => void;
  menuTopOffset: number;
  filterCounts: ReconFilterCounts;
  groupCards: string[];
  statusFilter: ReconStatusFilter;
  cardFilter: string | null;
  onApplyStatusFilter: (next: ReconStatusFilter) => void;
  onApplyCardFilter: (name: string) => void;
}

export default function ReconciliationFilterMenu({
  visible,
  onClose,
  menuTopOffset,
  filterCounts,
  groupCards,
  statusFilter,
  cardFilter,
  onApplyStatusFilter,
  onApplyCardFilter,
}: ReconciliationFilterMenuProps) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.filterOverlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="關閉過濾選單"
        />
        <View style={[styles.filterMenu, { marginTop: menuTopOffset }]}>
          <FilterOption
            label="全部"
            count={filterCounts.all}
            selected={statusFilter === 'all' && !cardFilter}
            onPress={() => onApplyStatusFilter('all')}
            colors={colors}
            styles={styles}
          />
          <FilterOption
            label="未完成"
            count={filterCounts.open}
            selected={statusFilter === 'open' && !cardFilter}
            onPress={() => onApplyStatusFilter('open')}
            colors={colors}
            styles={styles}
          />
          <FilterOption
            label="已完成"
            count={filterCounts.done}
            selected={statusFilter === 'done' && !cardFilter}
            onPress={() => onApplyStatusFilter('done')}
            colors={colors}
            styles={styles}
          />
          {groupCards.length > 1 ? (
            <>
              <View style={styles.filterSectionDivider} />
              {groupCards.map(name => (
                <FilterOption
                  key={name}
                  label={name}
                  count={filterCounts.byCard[name] || 0}
                  selected={cardFilter === name}
                  onPress={() => onApplyCardFilter(name)}
                  colors={colors}
                  styles={styles}
                />
              ))}
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function FilterOption({
  label,
  count,
  selected,
  onPress,
  colors,
  styles,
}: {
  label: string;
  count: number;
  selected: boolean;
  onPress: () => void;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.filterOption, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${label}，${count} 筆`}
    >
      <Text style={[styles.filterOptionLabel, selected && styles.filterOptionLabelActive]}>
        {label}
      </Text>
      <View style={styles.filterOptionRight}>
        <Text style={styles.filterOptionCount}>{count}</Text>
        {selected ? (
          <Ionicons name="checkmark" size={18} color={colors.primary} />
        ) : (
          <View style={styles.filterCheckSpacer} />
        )}
      </View>
    </Pressable>
  );
}

const createStyles = (
  colors: AppColors,
  typography: ReturnType<typeof useAppTheme>['typography']
) => StyleSheet.create({
  filterOverlay: {
    flex: 1,
    backgroundColor: colors.scrim ?? 'rgba(0,0,0,0.32)',
    paddingHorizontal: 16,
    alignItems: 'flex-end',
  },
  filterMenu: {
    width: 240,
    backgroundColor: colors.surfaceContainer,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
    overflow: 'hidden',
    paddingVertical: 6,
  },
  filterOption: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  filterOptionLabel: {
    ...typography.body,
    color: colors.textPrimary,
    fontWeight: '600',
    flexShrink: 1,
    marginRight: 8,
  },
  filterOptionLabelActive: {
    color: colors.primary,
  },
  filterOptionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterOptionCount: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
  },
  filterCheckSpacer: { width: 18 },
  filterSectionDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
    marginVertical: 4,
    marginHorizontal: 12,
  },
  pressed: { opacity: 0.72 },
});