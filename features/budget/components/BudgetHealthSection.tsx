import React, { memo, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatNumber } from '../../../utils/format';
import SectionHeader from '../../../components/ui/SectionHeader';
import HealthCheckCard from './HealthCheckCard';
import { ExpenseSpike, TransformedRecord } from '../../../types';

export interface BudgetHealthSectionProps {
    spikes: ExpenseSpike[];
    onSpikePress: (category: string, topTransactions: TransformedRecord[]) => void;
}

function BudgetHealthSection({ spikes, onSpikePress }: BudgetHealthSectionProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.healthSection}>
            <SectionHeader
                title="財務健檢"
                accent={spikes.length > 0 ? colors.red : colors.green}
                trailing={spikes.length > 0 ? (
                    <Text style={[styles.healthAlertCount, { color: colors.red }]}>
                        {spikes.length} 項異常
                    </Text>
                ) : undefined}
            />

            {spikes.length === 0 ? (
                <HealthCheckCard
                    variant="success"
                    title="本月消費控制良好"
                    description="未發現異常超支的消費分類，請繼續保持！"
                />
            ) : (
                <View style={styles.healthAlertList}>
                    {spikes.map((spike) => {
                        const isRed = spike.status === 'red';
                        const isNew = spike.status === 'new';
                        const variant = isRed ? 'red' : isNew ? 'new' : 'yellow';
                        const badge = isNew ? '全新類別' : isRed ? '嚴重超支' : '輕微超支';

                        const description = isNew
                            ? `本月新增支出 $${formatNumber(spike.currentSpent)}，過去 3 期無此項支出。`
                            : `本月 $${formatNumber(spike.currentSpent)}，為歷史平均 $${formatNumber(spike.avgSpent)} 的 ${Math.round(spike.ratio * 100)}%，超額 $${formatNumber(spike.difference)}。`;

                        return (
                            <View key={spike.category}>
                                <HealthCheckCard
                                    variant={variant}
                                    title={spike.category}
                                    description={description}
                                    badge={badge}
                                    onPress={() => {
                                        onSpikePress(spike.category, spike.topTransactions);
                                    }}
                                />
                            </View>
                        );
                    })}
                </View>
            )}
        </View>
    );
}

export default memo(BudgetHealthSection);

const createStyles = (colors: AppColors) => StyleSheet.create({
    healthSection: { marginTop: 24, marginBottom: 8 },
    healthAlertList: { gap: 10 },
    healthAlertCount: { fontSize: 12, fontWeight: '800', letterSpacing: 0.2 },
});