import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AppPressable from '../../../components/ui/AppPressable';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';

export const KpiMetric = memo(function KpiMetric({
    label,
    value,
    valueColor,
    onPress,
    colors,
}: {
    label: string;
    value: string;
    valueColor: string;
    onPress?: () => void;
    colors: AppColors;
}) {
    const styles = useMemo(() => createKpiStyles(colors), [colors]);
    const body = (
        <>
            <Text style={styles.kpiLabel}>{label}</Text>
            <Text
                style={[styles.kpiValue, { color: valueColor }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
            >
                {value}
            </Text>
        </>
    );
    if (!onPress) {
        return (
            <View style={styles.kpiMetric} accessibilityLabel={`${label} ${value}`}>
                {body}
            </View>
        );
    }
    return (
        <AppPressable
            onPress={onPress}
            style={styles.kpiMetric}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${label} ${value}`}
        >
            {body}
        </AppPressable>
    );
});

export const GlanceTile = memo(function GlanceTile({
    icon,
    label,
    value,
    hint,
    valueColor,
    onPress,
    colors,
}: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    value: string;
    hint?: string;
    valueColor?: string;
    onPress?: () => void;
    colors: AppColors;
}) {
    const styles = useMemo(() => createTileStyles(colors), [colors]);
    const body = (
        <>
            <Ionicons name={icon} size={16} color={colors.primary} />
            <Text style={styles.glanceLabel} numberOfLines={1}>{label}</Text>
            <Text style={[styles.glanceValue, valueColor ? { color: valueColor } : null]} numberOfLines={1}>{value}</Text>
            {hint ? <Text style={styles.glanceHint} numberOfLines={1}>{hint}</Text> : null}
        </>
    );
    if (!onPress) {
        return <View style={styles.glanceTile}>{body}</View>;
    }
    return (
        <AppPressable
            onPress={onPress}
            style={styles.glanceTile}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${label} ${value}${hint ? `，${hint}` : ''}`}
        >
            {body}
        </AppPressable>
    );
});

export const QualityTile = memo(function QualityTile({
    icon,
    label,
    value,
    hint,
    valueColor,
    onPress,
    colors,
}: {
    icon: React.ComponentProps<typeof Ionicons>['name'];
    label: string;
    value: string;
    hint?: string;
    valueColor?: string;
    onPress?: () => void;
    colors: AppColors;
}) {
    const styles = useMemo(() => createQualityStyles(colors), [colors]);
    const body = (
        <>
            <View style={styles.qualityHeader}>
                <Ionicons name={icon} size={15} color={colors.onSurfaceVariant} />
                <Text style={styles.qualityLabel} numberOfLines={1}>{label}</Text>
                {onPress ? (
                    <Ionicons name="chevron-forward" size={14} color={colors.textMuted} />
                ) : null}
            </View>
            <Text style={[styles.qualityValue, valueColor ? { color: valueColor } : null]} numberOfLines={1}>
                {value}
            </Text>
            {hint ? <Text style={styles.qualityHint} numberOfLines={2}>{hint}</Text> : null}
        </>
    );
    if (!onPress) {
        return <View style={styles.qualityTile}>{body}</View>;
    }
    return (
        <AppPressable
            onPress={onPress}
            style={styles.qualityTile}
            pressedStyle={styles.pressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel={`${label} ${value}${hint ? `，${hint}` : ''}`}
        >
            {body}
        </AppPressable>
    );
});

const createKpiStyles = (colors: AppColors) => StyleSheet.create({
    pressed: { opacity: 0.55 },
    kpiMetric: { flex: 1, alignItems: 'center', gap: 2, minWidth: 0, paddingHorizontal: 2 },
    kpiLabel: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
    kpiValue: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});

const createTileStyles = (colors: AppColors) => StyleSheet.create({
    pressed: { opacity: 0.55 },
    glanceTile: {
        flexBasis: '30%',
        flexGrow: 1,
        minHeight: 84,
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingHorizontal: 10,
        paddingVertical: 10,
        gap: 2,
    },
    glanceLabel: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
    glanceValue: { fontSize: 15, fontWeight: '700', color: colors.textPrimary, fontVariant: ['tabular-nums'] },
    glanceHint: { fontSize: 11, color: colors.textMuted },
});

const createQualityStyles = (colors: AppColors) => StyleSheet.create({
    pressed: { opacity: 0.55 },
    qualityTile: {
        flex: 1,
        minHeight: 96,
        backgroundColor: colors.surfaceContainer,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(RADIUS.md),
        paddingHorizontal: 12,
        paddingVertical: 12,
        gap: 3,
    },
    qualityHeader: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 18 },
    qualityLabel: { flex: 1, fontSize: 11, fontWeight: '600', color: colors.textMuted },
    qualityValue: { fontSize: 18, fontWeight: '800', color: colors.textPrimary, fontVariant: ['tabular-nums'] },
    qualityHint: { fontSize: 10, lineHeight: 14, color: colors.textMuted },
});