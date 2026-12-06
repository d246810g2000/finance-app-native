import React, { memo } from 'react';
import { Text, View } from 'react-native';
import { SHADOWS } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatInteger } from '../../../utils/format';
import type { AssetPeriodHistory } from '../../../viewModels/assetViewModel';
import type { DashboardStyles } from './dashboardStyles';

interface PeriodCardProps {
    data: AssetPeriodHistory;
    /** true：顯示現金結餘率徽章；false：顯示期末餘額。 */
    showRate: boolean;
    styles: DashboardStyles;
}

/**
 * 首頁「資產趨勢」與「現金結餘率」兩個 12 期彈窗共用的單期卡片。
 * 兩者只差在右上角顯示結餘率或期末餘額，其餘收支列完全相同。
 */
const PeriodCard = memo(function PeriodCard({ data, showRate, styles }: PeriodCardProps) {
    const { colors, typography } = useAppTheme();

    return (
        <View style={[styles.periodCard, SHADOWS.sm]}>
            <View style={styles.periodCardHeader}>
                <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>{data.monthLabel}</Text>
                {showRate ? (
                    <View style={[styles.rateBadge, { backgroundColor: data.rate >= 0 ? colors.greenLight : colors.redLight }]}>
                        <Text style={[styles.rateText, { color: data.rate >= 0 ? colors.green : colors.red }]}>
                            {data.rate.toFixed(1)}%
                        </Text>
                    </View>
                ) : (
                    <Text style={{ ...typography.h3, color: colors.textPrimary }}>
                        ${formatInteger(data.endBalance)}
                    </Text>
                )}
            </View>

            <View style={styles.statRow}>
                <Text style={styles.statLabel}>總收入</Text>
                <Text style={styles.statValue}>${formatInteger(data.income)}</Text>
            </View>
            <View style={styles.statRow}>
                <Text style={styles.statLabel}>總支出</Text>
                <Text style={styles.statValue}>${formatInteger(data.expense)}</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={[styles.statRow, { marginBottom: 0 }]}>
                <Text style={styles.statLabel}>{showRate ? '淨存額' : '淨變化'}</Text>
                <Text style={[styles.statValue, { color: data.net >= 0 ? colors.green : colors.red, fontWeight: '700' }]}>
                    {data.net >= 0 ? '+' : '-'}${formatInteger(Math.abs(data.net))}
                </Text>
            </View>
        </View>
    );
});

export default PeriodCard;
