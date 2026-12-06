import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import { RecordsViewMode } from './recordListTypes';

const viewModeShortLabel = (viewMode: RecordsViewMode) =>
    viewMode === 'day' ? '日' : viewMode === 'week' ? '週' : viewMode === 'month' ? '月' : '年';

interface RecordsNavHeaderTitleProps {
    inSearchMode: boolean;
    viewMode: RecordsViewMode;
    onPress: () => void;
}

export default function RecordsNavHeaderTitle({ inSearchMode, viewMode, onPress }: RecordsNavHeaderTitleProps) {
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);

    return (
        <Pressable
            onPress={onPress}
            style={styles.headerTitleContainer}
            accessibilityRole="button"
            accessibilityLabel="切換檢視模式"
        >
            <Text style={styles.headerTitleText}>{inSearchMode ? '搜尋結果' : '記錄'}</Text>
            {!inSearchMode && (
                <View style={styles.modeBadge}>
                    <Text style={styles.modeBadgeText}>{viewModeShortLabel(viewMode)}</Text>
                    <Ionicons name="chevron-down" size={12} color={colors.textSecondary} style={{ marginLeft: 2 }} />
                </View>
            )}
        </Pressable>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) => StyleSheet.create({
    headerTitleContainer: { flexDirection: 'row', alignItems: 'center' },
    headerTitleText: { ...typography.h3, fontSize: 17, marginRight: 6 },
    modeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surfaceVariant,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: RADIUS.full,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        minHeight: 28,
    },
    modeBadgeText: { fontSize: 12, fontWeight: '700', color: colors.onSurfaceVariant },
});