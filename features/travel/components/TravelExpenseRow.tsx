import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TransformedRecord } from '../../../types';
import { formatNT, getRecordTitle } from './travelDetailFormat';

interface TravelExpenseRowProps {
    record: TransformedRecord;
}

const TravelExpenseRow = memo(function TravelExpenseRow({ record }: TravelExpenseRowProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.expenseRow}>
            <View style={styles.expenseLeft}>
                <Text style={styles.expenseName} numberOfLines={1}>{getRecordTitle(record)}</Text>
                <Text style={styles.expenseMeta} numberOfLines={1}>
                    {[record['主類別'], record['商家'] || null].filter(Boolean).join(' · ')}
                </Text>
                {record['描述'] ? (
                    <Text style={styles.expenseDesc} numberOfLines={1}>{record['描述']}</Text>
                ) : null}
            </View>
            <Text style={styles.expenseAmount} selectable>{formatNT(Math.abs(record['金額']))}</Text>
        </View>
    );
});

export default TravelExpenseRow;

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
        expenseRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 12,
            paddingHorizontal: 16,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.divider,
            gap: 12,
        },
        expenseLeft: { flex: 1, minWidth: 0 },
        expenseName: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
        expenseMeta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
        expenseDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
        expenseAmount: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
    });