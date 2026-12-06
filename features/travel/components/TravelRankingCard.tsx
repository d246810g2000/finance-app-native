import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { AppColors, RADIUS, SHADOWS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TransformedRecord } from '../../../types';
import { formatNT, getRankLabel } from './travelDetailFormat';

interface TravelRankingCardProps {
    title: string;
    records: TransformedRecord[];
    onPressItem?: (record: TransformedRecord) => void;
}

export default function TravelRankingCard({ title, records, onPressItem }: TravelRankingCardProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    if (records.length === 0) return null;
    return (
        <View style={[styles.card, SHADOWS.sm, { paddingHorizontal: 0, paddingBottom: 4 }]}>
            <Text style={[styles.sectionTitle, { paddingHorizontal: 16 }]}>{title}</Text>
            {records.map((r, idx) => {
                const amount = Math.abs(r['金額']);
                const label = getRankLabel(r);
                const metaCat = r['子類別'] || r['主類別'] || '';
                const row = (
                    <View style={styles.rankRow}>
                        <Text style={styles.rankIndex}>{idx + 1}</Text>
                        <View style={styles.rankBody}>
                            <Text style={styles.rankName} numberOfLines={1}>{label}</Text>
                            <Text style={styles.rankMeta} numberOfLines={1}>
                                {r['日期'].replace(/\//g, '-')}
                                {metaCat ? ` · ${metaCat}` : ''}
                            </Text>
                        </View>
                        <Text style={styles.rankAmount}>{formatNT(amount)}</Text>
                    </View>
                );
                if (!onPressItem) {
                    return <View key={r.id || `rank-${idx}`}>{row}</View>;
                }
                return (
                    <Pressable
                        key={r.id || `rank-${idx}`}
                        onPress={() => onPressItem(r)}
                        style={({ pressed }) => [pressed ? { opacity: 0.85 } : null]}
                        accessibilityRole="button"
                        accessibilityLabel={`第 ${idx + 1} 名 ${label}`}
                    >
                        {row}
                    </Pressable>
                );
            })}
        </View>
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
        card: {
            backgroundColor: colors.surfaceContainer,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: 16,
            ...withContinuousRadius(RADIUS.lg),
        },
        sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 },
        rankRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 12,
            paddingHorizontal: 16,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.divider,
        },
        rankIndex: {
            width: 22,
            fontSize: 13,
            fontWeight: '700',
            color: colors.textMuted,
            textAlign: 'center',
            marginRight: 8,
        },
        rankBody: {
            flex: 1,
            minWidth: 0,
            marginRight: 12,
        },
        rankName: {
            fontSize: 15,
            fontWeight: '600',
            color: colors.textPrimary,
        },
        rankMeta: {
            fontSize: 12,
            color: colors.textMuted,
            marginTop: 2,
        },
        rankAmount: {
            fontSize: 15,
            fontWeight: '700',
            color: colors.textPrimary,
            letterSpacing: -0.3,
        },
    });