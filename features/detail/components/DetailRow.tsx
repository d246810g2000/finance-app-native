import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { formatNumber } from '../../../utils/format';
import type { TransformedRecord } from '../../../types';
import type { AppColors } from '../../../theme';
import type { useAppTheme } from '../../../context/ThemeContext';

export type DetailRowStyles = ReturnType<typeof createDetailRowStyles>;

const getRecordName = (r: TransformedRecord): string => {
    const parts = [r['主類別']];
    if (r['子類別']) parts.push(r['子類別']);
    if (r['商家']) parts.push(`(${r['商家']})`);
    return parts.join(' · ');
};

export { getRecordName };

export const DetailRow = memo(function DetailRow({
    item,
    styles,
}: {
    item: TransformedRecord;
    styles: DetailRowStyles;
}) {
    return (
        <View style={styles.row}>
            <View style={styles.rowLeft}>
                <Text style={styles.rowName} numberOfLines={1}>{getRecordName(item)}</Text>
                <Text style={styles.rowMeta} numberOfLines={1}>
                    {[item['日期'], item['帳戶'], item['專案']].filter(Boolean).join(' · ')}
                </Text>
                {item['描述'] ? <Text style={styles.rowDesc} numberOfLines={1}>{item['描述']}</Text> : null}
            </View>
            <Text
                style={[styles.rowAmount, item['金額'] >= 0 ? styles.amountGreen : styles.amountRed]}
                selectable
            >
                {item['金額'] >= 0 ? '+' : '-'}${formatNumber(Math.abs(item['金額']))}
            </Text>
        </View>
    );
});

export function createDetailRowStyles(
    colors: AppColors,
    typography: ReturnType<typeof useAppTheme>['typography'],
) {
    return StyleSheet.create({
        row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, minHeight: 56, backgroundColor: colors.surfaceContainer, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineVariant },
        rowLeft: { flex: 1, marginRight: 16 },
        rowName: { ...typography.body, fontWeight: '600', color: colors.textPrimary },
        rowMeta: { ...typography.caption, marginTop: 4 },
        rowDesc: { ...typography.bodySm, marginTop: 4 },
        rowAmount: { fontSize: 16, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
        amountGreen: { color: colors.green },
        amountRed: { color: colors.red },
    });
}
