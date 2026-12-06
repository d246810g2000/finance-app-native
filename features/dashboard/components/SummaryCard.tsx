import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import IconCircle from '../../../components/ui/IconCircle';
import type { AppColors } from '../../../theme';
import { formatInteger } from '../../../utils/format';
import type { DashboardStyles } from './dashboardStyles';

interface SummaryCardProps {
    title: string;
    value: number;
    previousValue: number;
    isPercentage?: boolean;
    invertColor?: boolean;
    onPress?: () => void;
    index?: number;
    fullWidth?: boolean;
    colors: AppColors;
    styles: DashboardStyles;
}

// ─── Summary Card ───
export const SummaryCard = memo(function SummaryCard({
    title,
    value,
    previousValue,
    isPercentage,
    invertColor,
    onPress,
    index,
    fullWidth,
    colors,
    styles,
}: SummaryCardProps) {
    const diff = value - previousValue;
    const pctChange = previousValue !== 0
        ? ((diff / Math.abs(previousValue)) * 100).toFixed(1)
        : (diff > 0 ? '∞' : (diff < 0 ? '-∞' : '0'));
    const isPositive = diff > 0;
    const isNegative = diff < 0;
    let changeColor: string = colors.textMuted;
    if (invertColor) {
        if (isPositive) changeColor = colors.red;
        else if (isNegative) changeColor = colors.green;
    } else {
        if (isPositive) changeColor = colors.green;
        else if (isNegative) changeColor = colors.red;
    }
    const displayValue = isPercentage ? `${value.toFixed(1)}%` : `$${formatInteger(value)}`;
    const arrow = isPositive ? '↑' : isNegative ? '↓' : '−';
    const iconMap: Record<string, React.ComponentProps<typeof Ionicons>['name']> = {
        '資產': 'wallet-outline', '收入': 'arrow-up-circle-outline', '支出': 'arrow-down-circle-outline',
        '現金結餘率': 'pie-chart-outline', '日均消費': 'cafe-outline',
    };
    const accentMap: Record<string, string> = {
        '資產': colors.primary, '收入': colors.green, '支出': colors.red,
        '現金結餘率': colors.blue, '日均消費': colors.yellow,
    };

    return (
        <Animated.View entering={FadeInDown.delay((index || 0) * 80).springify()} style={[styles.summaryCardContainer, fullWidth ? styles.summaryCardFull : styles.summaryCardHalf]}>
            <Pressable
                disabled={!onPress}
                onPress={onPress}
                accessibilityRole={onPress ? 'button' : 'text'}
                accessibilityLabel={`${title} ${displayValue}，${arrow}${Math.abs(diff).toFixed(1)}%，點擊查看詳細`}
                style={({ pressed }) => [
                    styles.summaryCardWrapper,
                    pressed && onPress ? { opacity: 0.88, transform: [{ scale: 0.97 }] } : null,
                ]}
            >
                <View style={[styles.summaryCardInner, { borderColor: colors.outlineVariant }]}>
                    <View style={[styles.summaryAccentStrip, { backgroundColor: accentMap[title] || colors.primary }]} />
                    <View style={styles.summaryCardBody}>
                        <View style={styles.summaryCardHeader}>
                            <IconCircle
                                name={iconMap[title] || 'stats-chart-outline'}
                                color={accentMap[title] || colors.primary}
                                size={34}
                                iconSize={18}
                            />
                            <Text style={styles.summaryCardTitle}>{title}</Text>
                        </View>
                        <Text style={styles.summaryCardValue} numberOfLines={1} adjustsFontSizeToFit selectable>
                            {displayValue}
                        </Text>
                        {!isNaN(previousValue) ? (
                            <View style={styles.summaryCardChange}>
                                <View style={[
                                    styles.summaryCardBadge,
                                    { backgroundColor: isPositive ? (invertColor ? colors.redLight : colors.greenLight) : (invertColor ? colors.greenLight : colors.redLight) }
                                ]}>
                                    <Text style={[styles.summaryCardChangeText, { color: changeColor }]}>
                                        {arrow} {isPercentage ? `${Math.abs(diff).toFixed(1)}%` : `${pctChange}%`}
                                    </Text>
                                </View>
                                <Text style={styles.summaryCardChangeLabel}>vs 上期</Text>
                            </View>
                        ) : null}
                    </View>
                </View>
            </Pressable>
        </Animated.View>
    );
});

export default SummaryCard;
