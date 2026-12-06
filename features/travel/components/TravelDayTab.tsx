import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AppColors, CATEGORY_COLORS, RADIUS, SHADOWS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TransformedRecord } from '../../../types';
import EmptyState from '../../../components/ui/EmptyState';
import { formatCapsuleDateLabel } from './DateCapsuleFilter';
import TravelExpenseRow from './TravelExpenseRow';
import TravelRankingCard from './TravelRankingCard';
import { formatNT } from './travelDetailFormat';

interface TravelDayTabProps {
    date: string;
    total: number;
    count: number;
    categories: { category: string; amount: number }[];
    records: TransformedRecord[];
}

export default function TravelDayTab({ date, total, count, categories, records }: TravelDayTabProps) {
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const dayTotalCat = categories.reduce((s, c) => s + c.amount, 0);
    const dayTopExpenses = records.slice(0, 5);

    return (
        <>
            <View style={[styles.card, SHADOWS.sm]}>
                <Text style={styles.cardLabel}>{formatCapsuleDateLabel(date)} 花費</Text>
                <Text style={styles.heroAmount}>{formatNT(total)}</Text>
                <Text style={styles.heroSub}>{count} 筆</Text>
            </View>

            {categories.length > 0 ? (
                <View style={[styles.card, SHADOWS.sm]}>
                    <Text style={styles.sectionTitle}>當日分類</Text>
                    <View style={styles.miniCatList}>
                        {categories.map((c, i) => {
                            const color = CATEGORY_COLORS[i % CATEGORY_COLORS.length] as string;
                            const pct = dayTotalCat > 0 ? (c.amount / dayTotalCat) * 100 : 0;
                            return (
                                <View key={c.category} style={styles.miniCatRow}>
                                    <View style={styles.miniCatLeft}>
                                        <View style={[styles.legendDot, { backgroundColor: color }]} />
                                        <Text style={styles.miniCatName} numberOfLines={1}>{c.category}</Text>
                                    </View>
                                    <View style={styles.miniCatBarTrack}>
                                        <View style={[styles.miniCatBarFill, { width: `${pct}%` as `${number}%`, backgroundColor: color }]} />
                                    </View>
                                    <Text style={styles.miniCatAmount}>{formatNT(c.amount)}</Text>
                                </View>
                            );
                        })}
                    </View>
                </View>
            ) : null}

            <TravelRankingCard title="當日花費排名" records={dayTopExpenses} />

            <View style={[styles.card, SHADOWS.sm, { paddingHorizontal: 0, paddingVertical: 8 }]}>
                <Text style={[styles.sectionTitle, { paddingHorizontal: 16, marginBottom: 4 }]}>消費明細</Text>
                {records.length === 0 ? (
                    <EmptyState icon="receipt-outline" title="當日無消費" />
                ) : (
                    records.map((r, idx) => (
                        <TravelExpenseRow key={r.id || `${r['日期']}-${idx}`} record={r} />
                    ))
                )}
            </View>
        </>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) =>
    StyleSheet.create({
        card: {
            backgroundColor: colors.surfaceContainer,
            borderWidth: 1,
            borderColor: colors.outlineVariant,
            padding: 16,
            ...withContinuousRadius(RADIUS.lg),
        },
        cardLabel: { ...typography.bodySm, color: colors.textSecondary, fontWeight: '600' },
        heroAmount: {
            fontSize: 32,
            fontWeight: '800',
            color: colors.textPrimary,
            letterSpacing: -0.5,
            marginTop: 8,
            textAlign: 'center',
        },
        heroSub: { ...typography.bodySm, color: colors.textMuted, textAlign: 'center', marginTop: 4 },
        sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 12 },
        legendDot: { width: 8, height: 8, borderRadius: 4 },
        miniCatList: { gap: 10 },
        miniCatRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
        miniCatLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, width: 72 },
        miniCatName: { fontSize: 12, fontWeight: '600', color: colors.textPrimary, flex: 1 },
        miniCatBarTrack: {
            flex: 1,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.divider,
            overflow: 'hidden',
        },
        miniCatBarFill: { height: '100%', borderRadius: 3 },
        miniCatAmount: { fontSize: 11, fontWeight: '700', color: colors.textPrimary, width: 72, textAlign: 'right' },
    });