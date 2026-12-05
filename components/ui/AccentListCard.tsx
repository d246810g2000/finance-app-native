import React, { memo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, StyleProp, ViewStyle, type ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Reanimated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import { hapticSelection } from '../../utils/haptics';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];
type Typography = ReturnType<typeof useAppTheme>['typography'];

export interface MetaEntry {
    icon?: IoniconsName;
    text: string;
}

interface AccentListCardProps {
    /** 左側色條顏色，預設 primary */
    accentColor?: ColorValue;
    title?: string;
    titleBadge?: React.ReactNode;
    amount?: string;
    amountColor?: ColorValue;
    meta?: MetaEntry[];
    metaTrailing?: React.ReactNode;
    onPress?: () => void;
    onLongPress?: () => void;
    accessibilityLabel?: string;
    style?: StyleProp<ViewStyle>;
    children?: React.ReactNode;
}

export default memo(function AccentListCard({
    accentColor,
    title,
    titleBadge,
    amount,
    amountColor,
    meta,
    metaTrailing,
    onPress,
    onLongPress,
    accessibilityLabel,
    style,
    children,
}: AccentListCardProps) {
    const { colors, typography } = useAppTheme();
    const styles = getStyles(colors, typography);
    const strip = accentColor ?? colors.primary;
    const amtColor = amountColor ?? strip;
    const scale = useSharedValue(1);
    const [isPressed, setIsPressed] = useState(false);

    const animatedCardStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const handlePressIn = () => {
        if (onPress || onLongPress) {
            scale.value = withTiming(0.98, { duration: 120 });
            setIsPressed(true);
            hapticSelection();
        }
    };

    return (
        <Pressable
            onPress={onPress}
            onLongPress={onLongPress}
            disabled={!onPress && !onLongPress}
            onPressIn={handlePressIn}
            onPressOut={() => { scale.value = withTiming(1, { duration: 160 }); setIsPressed(false); }}
            style={style}
            accessibilityRole={onPress ? 'button' : undefined}
            accessibilityLabel={accessibilityLabel}
        >
            <Reanimated.View style={[styles.card, isPressed && styles.cardPressed, animatedCardStyle]}>
                <View style={[styles.accentStrip, { backgroundColor: strip }]} />
                <View style={styles.cardContent}>
                    {title !== undefined ? (
                        <View style={styles.topRow}>
                            <Text style={styles.title} numberOfLines={1}>{title}</Text>
                            {titleBadge}
                            {amount !== undefined ? (
                                <Text style={[styles.amount, { color: amtColor }]} selectable>{amount}</Text>
                            ) : null}
                        </View>
                    ) : null}

                    {meta && meta.length > 0 ? (
                        <View style={styles.bottomRow}>
                            {meta.map((m, idx) => (
                                <View key={m.icon ? `${m.icon}-${m.text}` : `${m.text}-${idx}`} style={styles.metaItem}>
                                    {m.icon ? (
                                        <Ionicons name={m.icon} size={12} color={colors.onSurfaceVariant} />
                                    ) : null}
                                    <Text style={styles.metaText}>{m.text}</Text>
                                </View>
                            ))}
                            {metaTrailing}
                        </View>
                    ) : null}

                    {children}
                </View>
            </Reanimated.View>
        </Pressable>
    );
});

const createStyles = (colors: AppColors, typography: Typography) =>
    StyleSheet.create({
        card: {
            flexDirection: 'row',
            ...withContinuousRadius(RADIUS.sm),
            minHeight: 56,
            marginBottom: 10,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            overflow: 'hidden',
            backgroundColor: colors.surfaceContainer,
        },
        cardPressed: {
            backgroundColor: colors.surfaceVariant,
        },
        accentStrip: { width: 3 },
        cardContent: {
            flex: 1,
            paddingVertical: 14,
            paddingHorizontal: 14,
            paddingLeft: 12,
            justifyContent: 'center',
            gap: 6,
        },
        topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 22 },
        title: { ...typography.cardTitle, flex: 1 },
        amount: { ...typography.amount, fontSize: 16 },
        bottomRow: { flexDirection: 'row', gap: 12, alignItems: 'center', flexWrap: 'wrap' },
        metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
        metaText: { fontSize: 12, fontWeight: '600', color: colors.onSurfaceVariant },
    });

/**
 * 列表列共用同一組樣式。
 * 每張卡片各自 `StyleSheet.create` 會在長列表捲動時產生大量一次性物件，
 * 這裡以主題物件為 key 快取，主題切換時才重建。
 */
let cachedStyles: ReturnType<typeof createStyles> | null = null;
let cachedColors: AppColors | null = null;
let cachedTypography: Typography | null = null;

function getStyles(colors: AppColors, typography: Typography) {
    if (!cachedStyles || cachedColors !== colors || cachedTypography !== typography) {
        cachedStyles = createStyles(colors, typography);
        cachedColors = colors;
        cachedTypography = typography;
    }
    return cachedStyles;
}
