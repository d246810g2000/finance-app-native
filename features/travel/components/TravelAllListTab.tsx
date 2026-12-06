import React, { useMemo, useCallback } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TransformedRecord } from '../../../types';
import { formatCapsuleDateLabel } from './DateCapsuleFilter';
import TravelExpenseRow from './TravelExpenseRow';
import { formatNT } from './travelDetailFormat';

type AllListFlatItem =
    | { kind: 'header'; key: string; date: string; total: number }
    | { kind: 'row'; key: string; record: TransformedRecord };

interface TravelAllListTabProps {
    groups: { date: string; total: number; records: TransformedRecord[] }[];
    onBackToOverview: () => void;
    bottomInset: number;
}

export default function TravelAllListTab({ groups, onBackToOverview, bottomInset }: TravelAllListTabProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const flatData = useMemo(() => {
        const items: AllListFlatItem[] = [];
        groups.forEach((g) => {
            items.push({ kind: 'header', key: `h-${g.date}`, date: g.date, total: g.total });
            g.records.forEach((r, idx) => {
                const id = r.id != null && String(r.id).length > 0
                    ? String(r.id)
                    : `${g.date}-${r['金額']}-${r['主類別']}-${idx}`;
                items.push({ kind: 'row', key: id, record: r });
            });
        });
        return items;
    }, [groups]);

    const keyExtractor = useCallback((item: AllListFlatItem) => item.key, []);

    const renderItem = useCallback(({ item }: { item: AllListFlatItem }) => {
        if (item.kind === 'header') {
            return (
                <View style={[styles.card, styles.allListGroupCard]}>
                    <View style={styles.groupHeader}>
                        <Text style={styles.groupDate}>{formatCapsuleDateLabel(item.date)}</Text>
                        <Text style={styles.groupTotal}>{formatNT(item.total)}</Text>
                    </View>
                </View>
            );
        }
        return (
            <View style={[styles.card, styles.allListRowCard]}>
                <TravelExpenseRow record={item.record} />
            </View>
        );
    }, [styles]);

    return (
        <View style={styles.allListWrap}>
            <View style={styles.allListHeader}>
                <Text style={styles.sectionTitle}>全部明細</Text>
                <Pressable onPress={onBackToOverview} hitSlop={8} accessibilityRole="button" accessibilityLabel="返回總覽">
                    <Text style={styles.backToOverview}>返回總覽</Text>
                </Pressable>
            </View>
            <FlashList
                data={flatData}
                renderItem={renderItem}
                keyExtractor={keyExtractor}
                getItemType={(item) => item.kind}
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: bottomInset + 28 }}
            />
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
        allListWrap: { flex: 1 },
        allListHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 4,
            paddingHorizontal: 16,
            paddingTop: 8,
        },
        allListGroupCard: {
            paddingHorizontal: 0,
            paddingTop: 12,
            paddingBottom: 4,
            marginBottom: 0,
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
        },
        allListRowCard: {
            paddingHorizontal: 0,
            paddingVertical: 0,
            marginBottom: 0,
            borderTopWidth: 0,
            borderTopLeftRadius: 0,
            borderTopRightRadius: 0,
        },
        backToOverview: { fontSize: 14, fontWeight: '700', color: colors.primary },
        groupHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 16,
            marginBottom: 4,
        },
        groupDate: { fontSize: 14, fontWeight: '700', color: colors.textSecondary },
        groupTotal: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
    });