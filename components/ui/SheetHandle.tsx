import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';

/**
 * 底部彈窗拖曳指示條標準尺寸。
 * 列高 = marginTop 12 + bar 4 + marginBottom 8 = 24（與 BottomSheet 常數一致）。
 */
export const SHEET_HANDLE_HEIGHT = 24;

/**
 * 全 App 共用的 sheet／modal 頂部 handle。
 * 統一為 32×4、outline 色，避免各 Modal 各自寫 32/36/40、4/5 高。
 */
export default function SheetHandle() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return <View style={styles.handle} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    handle: {
      width: 32,
      height: 4,
      backgroundColor: colors.outline,
      alignSelf: 'center',
      marginTop: 12,
      marginBottom: 8,
      ...withContinuousRadius(RADIUS.full),
    },
  });
