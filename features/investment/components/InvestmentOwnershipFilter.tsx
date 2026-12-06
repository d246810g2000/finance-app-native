import React, { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AccountScopeSegmented, { type AccountScope } from '../../../components/ui/AccountScopeSegmented';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';

interface InvestmentOwnershipFilterProps {
  lastSyncLabel: string;
  hasStockData: boolean;
  syncing: boolean;
  onSyncPress: () => void;
  ownership: AccountScope;
  onOwnershipChange: (value: AccountScope) => void;
  accountFilter: string | null;
  onClearAccountFilter: () => void;
}

export default function InvestmentOwnershipFilter({
  lastSyncLabel,
  hasStockData,
  syncing,
  onSyncPress,
  ownership,
  onOwnershipChange,
  accountFilter,
  onClearAccountFilter,
}: InvestmentOwnershipFilterProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleSyncPress = useCallback(() => {
    onSyncPress();
  }, [onSyncPress]);

  return (
    <View style={styles.filterSection}>
      <View style={styles.filterCopy}>
        <Text style={styles.controlLabel}>帳戶範圍</Text>
        <Text style={styles.syncLabel}>更新 {lastSyncLabel}</Text>
      </View>
      <View style={styles.filterControls}>
        {hasStockData ? (
          <Pressable
            onPress={handleSyncPress}
            disabled={syncing}
            style={({ pressed }) => [styles.syncIconButton, pressed && styles.syncIconButtonPressed]}
            accessibilityRole="button"
            accessibilityLabel="同步股票收盤價"
          >
            {syncing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="refresh" size={18} color={colors.primary} />
            )}
          </Pressable>
        ) : null}
        <AccountScopeSegmented
          value={ownership}
          onChange={onOwnershipChange}
        />
      </View>
      {accountFilter ? (
        <View style={styles.accountFilterBanner}>
          <Ionicons name="wallet-outline" size={15} color={colors.primary} />
          <Text style={styles.accountFilterText} numberOfLines={1}>帳戶：{accountFilter}</Text>
          <Pressable
            onPress={onClearAccountFilter}
            style={styles.accountFilterClear}
            accessibilityRole="button"
            accessibilityLabel="清除帳戶篩選"
          >
            <Ionicons name="close-circle" size={18} color={colors.primary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  filterSection: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 0,
    gap: 8,
  },
  controlLabel: { color: colors.onSurfaceVariant, fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  filterCopy: {
    minWidth: 0,
    flexShrink: 1,
  },
  syncLabel: {
    marginTop: 2,
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  filterControls: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  syncIconButton: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 32,
    height: 32,
    backgroundColor: colors.surfaceVariant,
    ...withContinuousRadius(RADIUS.full),
  },
  syncIconButtonPressed: { backgroundColor: colors.statePressed },
  accountFilterBanner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    minHeight: 36,
    backgroundColor: colors.primaryContainer,
    ...withContinuousRadius(RADIUS.sm),
  },
  accountFilterText: { flex: 1, color: colors.onPrimaryContainer, fontSize: 12, fontWeight: '700' },
  accountFilterClear: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
});