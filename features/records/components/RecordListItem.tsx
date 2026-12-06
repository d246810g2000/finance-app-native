import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import AccentListCard, { MetaEntry } from '../../../components/ui/AccentListCard';
import { AppColors, RADIUS } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { TransformedRecord } from '../../../types';
import { formatNumber } from '../../../utils/format';

const getTypeColors = (colors: AppColors): Record<string, string> => ({
    '支出': colors.red, '收入': colors.green, '轉帳': colors.blue,
    '轉出': colors.red, '轉入': colors.green,
});

export interface RecordListItemProps {
    item: TransformedRecord;
    onPress: (item: TransformedRecord) => void;
}

const RecordListItem = memo(function RecordListItem({ item, onPress }: RecordListItemProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const typeColors = useMemo(() => getTypeColors(colors), [colors]);

    const isTransfer = item['記錄類型'] === '轉帳';
    const typeColor = isTransfer ? colors.blue : (typeColors[item['記錄類型']] || colors.textMuted);

    if (isTransfer) {
        const fromAccount = item['帳戶'];
        const toAccount = item['描述'];
        const meta: MetaEntry[] = [];
        if (item['時間'] !== '09:00') meta.push({ icon: 'time-outline', text: item['時間'] });
        if (item['專案']) meta.push({ icon: 'folder-outline', text: item['專案'] });
        return (
            <AccentListCard
                onPress={() => onPress(item)}
                accentColor={colors.blue}
                title={`${fromAccount} » ${toAccount}`}
                titleBadge={(
                    <View style={[styles.categoryBadge, { backgroundColor: colors.blueLight, borderColor: colors.outlineVariant }]}>
                        <Text style={[styles.categoryBadgeText, { color: colors.blue }]}>轉帳</Text>
                    </View>
                )}
                amount={`$${formatNumber(item['金額'])}`}
                amountColor={colors.blue}
                meta={meta}
            />
        );
    }

    const meta: MetaEntry[] = [];
    if (item['時間'] !== '09:00') meta.push({ icon: 'time-outline', text: item['時間'] });
    if (item['帳戶']) meta.push({ icon: 'card-outline', text: item['帳戶'] });
    if (item['專案']) meta.push({ icon: 'folder-outline', text: item['專案'] });

    return (
        <AccentListCard
            onPress={() => onPress(item)}
            accentColor={typeColor}
            title={item['商家'] || item['名稱'] || '未命名'}
            titleBadge={(
                <View style={styles.categoryBadge}>
                    <Text style={styles.categoryBadgeText}>{item['主類別']}</Text>
                </View>
            )}
            amount={formatNumber(item['金額'])}
            amountColor={item['金額'] >= 0 ? colors.green : colors.red}
            meta={meta}
            metaTrailing={item['描述'] ? <Text style={styles.metaDesc} numberOfLines={1}>{item['描述']}</Text> : undefined}
        />
    );
});

export default RecordListItem;

const createStyles = (colors: AppColors) => StyleSheet.create({
    categoryBadge: {
        backgroundColor: colors.primaryContainer,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: RADIUS.full,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        marginHorizontal: 6,
    },
    categoryBadgeText: { color: colors.onPrimaryContainer, fontSize: 11, fontWeight: '700' },
    metaDesc: { fontSize: 12, fontWeight: '400', color: colors.onSurfaceVariant, flex: 1 },
});