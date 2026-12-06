import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../context/ThemeContext';

interface HeaderActionButtonProps {
    onPress: () => void;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    accessibilityLabel: string;
    color?: string;
    size?: number;
}

/**
 * 原生 header 右側的圖示按鈕（首頁帳戶設定、專案設定共用）。
 * 外觀是透明的 44×44 可點區，icon 預設 textSecondary。
 */
export default function HeaderActionButton({
    onPress,
    icon,
    accessibilityLabel,
    color,
    size = 22,
}: HeaderActionButtonProps) {
    const { colors } = useAppTheme();

    return (
        <Pressable
            onPress={onPress}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={({ pressed }) => [styles.button, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
        >
            <Ionicons name={icon} size={size} color={color ?? colors.textSecondary} />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    button: {
        minWidth: 44,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        opacity: 0.5,
    },
});
