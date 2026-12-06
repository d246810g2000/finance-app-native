import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';

interface InvestmentSyncErrorBannerProps {
  errors: string[];
}

export default function InvestmentSyncErrorBanner({ errors }: InvestmentSyncErrorBannerProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (errors.length === 0) return null;

  return (
    <View style={[styles.errorBox, { borderColor: colors.outlineVariant }]}>
      {errors.map(error => (
        <Text key={error} style={styles.errorText} numberOfLines={2}>{error}</Text>
      ))}
    </View>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  errorBox: {
    marginTop: 18,
    padding: 12,
    gap: 5,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: colors.errorContainer,
    ...withContinuousRadius(RADIUS.sm),
  },
  errorText: { fontSize: 12, color: colors.onSurfaceVariant },
});