import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Pressable, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import SheetHandle from '../../../components/ui/SheetHandle';
import { formatPeriodRangeLabel, StatementPeriod } from '../../../services/reconciliation/reconciliationService';

interface GroupDayInfo {
  inconsistent: boolean;
  days: number[];
}

interface ReconciliationModalHeaderProps {
  groupName: string | undefined;
  cardName: string;
  cycleSummary: string;
  groupCards: string[];
  groupDay: GroupDayInfo;
  period: StatementPeriod;
  keyword: string;
  onKeywordChange: (value: string) => void;
  filterLabel: string;
  filterActive: boolean;
  filterMenuVisible: boolean;
  onOpenFilterMenu: () => void;
  onOpenMenu: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
  onShiftPeriod: (delta: number) => void;
}

export default function ReconciliationModalHeader({
  groupName,
  cardName,
  cycleSummary,
  groupCards,
  groupDay,
  period,
  keyword,
  onKeywordChange,
  filterLabel,
  filterActive,
  filterMenuVisible,
  onOpenFilterMenu,
  onOpenMenu,
  onClose,
  onOpenSettings,
  onShiftPeriod,
}: ReconciliationModalHeaderProps) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);

  return (
  <>
    <SheetHandle />
    <View style={styles.header}>
      <View style={styles.headerTop}>
        <Ionicons
          name="checkmark-done-outline"
          size={24}
          color={colors.primary}
          style={styles.headerIcon}
        />
        <View style={styles.headerCopy}>
          <Text style={styles.title} numberOfLines={1}>對帳模式</Text>
          <Text style={styles.cardLabel} numberOfLines={1}>
            {groupName || cardName} · {cycleSummary}
          </Text>
        </View>
        <Pressable
          style={({ pressed }) => [styles.headerActionBtn, pressed && styles.pressed]}
          onPress={onOpenMenu}
          accessibilityRole="button"
          accessibilityLabel="開啟對帳選單"
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textPrimary} />
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.headerActionBtn, pressed && styles.pressed]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="關閉對帳模式"
        >
          <Ionicons name="close" size={21} color={colors.textPrimary} />
        </Pressable>
      </View>

      {groupCards.length > 1 ? (
        <Text style={styles.memberText} numberOfLines={2}>
          {groupCards.join('、')}
        </Text>
      ) : null}

      {groupDay.inconsistent ? (
        <Pressable
          style={styles.warnBanner}
          onPress={onOpenSettings}
        >
          <Ionicons name="warning-outline" size={15} color={colors.yellow} />
          <Text style={styles.warnBannerText}>
            群組成員結帳日不一致（{groupDay.days.join('、')} 日），點此統一設定
          </Text>
        </Pressable>
      ) : null}

      <View style={styles.navigator}>
        <Pressable
          onPress={() => onShiftPeriod(-1)}
          style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="上一帳單週期"
        >
          <Ionicons name="chevron-back" size={22} color={colors.textPrimary} />
        </Pressable>
        <View style={styles.navCenter}>
          <Text style={styles.navPeriod}>{period.periodKey}</Text>
          <Text style={styles.navRange}>{formatPeriodRangeLabel(period)}</Text>
        </View>
        <Pressable
          onPress={() => onShiftPeriod(1)}
          style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="下一帳單週期"
        >
          <Ionicons name="chevron-forward" size={22} color={colors.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.filterBar}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={keyword}
            onChangeText={onKeywordChange}
            placeholder="搜尋分類、商家、備註…"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel="搜尋對帳交易"
          />
          {keyword.length > 0 ? (
            <Pressable
              onPress={() => onKeywordChange('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="清除搜尋"
            >
              <Ionicons name="close-circle" size={16} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
        <Pressable
          style={({ pressed }) => [
            styles.filterChip,
            filterActive && styles.filterChipActive,
            pressed && styles.pressed,
          ]}
          onPress={onOpenFilterMenu}
          accessibilityRole="button"
          accessibilityLabel={`條件過濾，目前 ${filterLabel}`}
          accessibilityState={{ expanded: filterMenuVisible }}
        >
          <Ionicons
            name={filterActive ? 'funnel' : 'funnel-outline'}
            size={15}
            color={filterActive ? colors.primary : colors.textMuted}
          />
          <Text
            style={[styles.filterChipText, filterActive && styles.filterChipTextActive]}
            numberOfLines={1}
          >
            {filterLabel}
          </Text>
          <Ionicons
            name="chevron-down"
            size={14}
            color={filterActive ? colors.primary : colors.textMuted}
          />
        </Pressable>
      </View>
    </View>
  </>
  );
}

const createStyles = (
  colors: AppColors,
  typography: ReturnType<typeof useAppTheme>['typography']
) => StyleSheet.create({
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    backgroundColor: colors.surfaceContainer,
  },
  headerTop: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  headerIcon: { marginRight: 10 },
  headerCopy: { flex: 1, marginRight: 6 },
  title: { ...typography.h3, letterSpacing: -0.3 },
  cardLabel: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  memberText: {
    ...typography.caption,
    color: colors.textSecondary,
    backgroundColor: colors.primaryContainer,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    marginBottom: 4,
  },
  warnBanner: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.yellowLight,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 6,
  },
  warnBannerText: {
    ...typography.caption,
    color: colors.yellow,
    fontWeight: '700',
    flex: 1,
  },
  headerActionBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navigator: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  navButton: {
    padding: 8,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  navCenter: { flex: 1, alignItems: 'center' },
  navPeriod: { ...typography.subtitle, fontWeight: '800', color: colors.textPrimary },
  navRange: { ...typography.caption, color: colors.textMuted, marginTop: 2 },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  searchBox: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  searchInput: {
    flex: 1,
    ...typography.bodySm,
    color: colors.textPrimary,
    paddingVertical: 8,
  },
  filterChip: {
    maxWidth: 132,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.outlineVariant,
  },
  filterChipActive: {
    backgroundColor: colors.primaryContainer,
    borderColor: colors.primary,
  },
  filterChipText: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
    flexShrink: 1,
  },
  filterChipTextActive: {
    color: colors.primary,
  },
  pressed: { opacity: 0.72 },
});