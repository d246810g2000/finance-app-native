import React from 'react';
import { View, Text, Pressable, StyleSheet, type ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

export interface MenuRowProps {
  icon: IoniconsName;
  label: string;
  subtitle?: string;
  iconColor: ColorValue;
  iconBg: ColorValue;
  onPress: () => void;
  colors: ReturnType<typeof useAppTheme>['colors'];
  styles: {
    menuItemPressable: object;
    menuItemPressed: object;
    menuItemRow: object;
    menuIconCircle: object;
    menuLabelWrap: object;
    menuText: object;
    menuSubtext: object;
    menuChevron: object;
    itemDivider: object;
  };
  showDivider?: boolean;
  testID?: string;
}

/** 漢堡選單列：圖示 + 標題／副標 + chevron。 */
export default function MenuRow({
  icon,
  label,
  subtitle,
  iconColor,
  iconBg,
  onPress,
  colors,
  styles,
  showDivider,
  testID,
}: MenuRowProps) {
  return (
    <>
      <Pressable
        onPress={onPress}
        android_ripple={{ color: colors.statePressed }}
        style={({ pressed }) => [styles.menuItemPressable, pressed && styles.menuItemPressed]}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={testID}
      >
        <View style={styles.menuItemRow}>
          <View style={[styles.menuIconCircle, { backgroundColor: iconBg }]}>
            <Ionicons name={icon} size={20} color={iconColor} />
          </View>
          <View style={styles.menuLabelWrap}>
            <Text style={styles.menuText} numberOfLines={1}>{label}</Text>
            {subtitle ? (
              <Text style={styles.menuSubtext} numberOfLines={1}>{subtitle}</Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} style={styles.menuChevron} />
        </View>
      </Pressable>
      {showDivider ? <View style={styles.itemDivider} /> : null}
    </>
  );
}
