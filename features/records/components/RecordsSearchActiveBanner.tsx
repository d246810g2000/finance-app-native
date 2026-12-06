import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchFilters } from '../../../context/FinanceUIContext';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';

interface RecordsSearchActiveBannerProps {
    filters: SearchFilters;
    resultCount: number;
    onClear: () => void;
}

export default function RecordsSearchActiveBanner({ filters, resultCount, onClear }: RecordsSearchActiveBannerProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.searchActiveBanner}>
            <View style={{ flex: 1 }}>
                <Text style={styles.searchActiveTitle}>搜尋結果 (共 {resultCount} 筆)</Text>
                <Text style={styles.searchActiveSub} numberOfLines={1}>
                    {filters.keyword ? `關鍵字: ${filters.keyword} ` : ''}
                    {filters.category ? `類別: ${filters.category} ` : ''}
                    {filters.account ? `帳戶: ${filters.account} ` : ''}
                    {filters.project ? `專案: ${filters.project} ` : ''}
                    {(filters.minAmount !== null || filters.maxAmount !== null) ? `金額: ${filters.minAmount || 0}~${filters.maxAmount || '∞'} ` : ''}
                    {filters.startDate ? '日期區間 ' : ''}
                </Text>
            </View>
            <Pressable style={({ pressed }) => [styles.searchClearBtn, pressed && { opacity: 0.7 }]} onPress={onClear}>
                <Text style={styles.searchClearText}>清除</Text>
                <Ionicons name="close-circle" size={16} color={colors.primary} />
            </Pressable>
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    searchActiveBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 4,
        paddingHorizontal: 16,
    },
    searchActiveTitle: { fontSize: 16, fontWeight: '800', color: colors.onSurface },
    searchActiveSub: { fontSize: 12, color: colors.onSurfaceVariant, marginTop: 2 },
    searchClearBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.primaryContainer,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: RADIUS.full,
        minHeight: 36,
        gap: 4,
    },
    searchClearText: { fontSize: 13, fontWeight: '700', color: colors.onPrimaryContainer },
});