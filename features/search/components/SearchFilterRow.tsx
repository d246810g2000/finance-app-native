import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';

interface SearchFilterRowProps {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value: string;
  placeholder?: string;
  onPress: () => void;
}

export default function SearchFilterRow({
  icon,
  label,
  value,
  placeholder = '全部',
  onPress,
}: SearchFilterRowProps) {
  const { colors } = useAppTheme();
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  return (
    <Pressable
      style={({ pressed }) => [styles.filterRow, pressed && { opacity: 0.7 }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`篩選${label}，目前 ${value || placeholder}`}
    >
      <View style={styles.filterIconLabel}>
        <View style={styles.filterIconBg}>
          <Ionicons name={icon} size={18} color={colors.primary} />
        </View>
        <Text style={styles.rowLabel}>{label}</Text>
      </View>
      <View style={styles.filterValueContainer}>
        <Text style={[styles.rowValue, !value && styles.rowPlaceholder]}>
          {value || placeholder}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 14,
      paddingHorizontal: 14,
    },
    filterIconLabel: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    filterIconBg: {
      width: 32,
      height: 32,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primaryContainer,
      ...withContinuousRadius(RADIUS.sm),
    },
    rowLabel: {
      fontSize: 15,
      color: colors.textPrimary,
      fontWeight: '600',
      includeFontPadding: false,
    },
    filterValueContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      flexShrink: 0,
    },
    rowValue: {
      fontSize: 14,
      color: colors.textSecondary,
      marginRight: 4,
      fontWeight: '600',
      includeFontPadding: false,
    },
    rowPlaceholder: {
      color: colors.textMuted,
      fontWeight: '500',
    },
  });
