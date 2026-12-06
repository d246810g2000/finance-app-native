import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LineChartBicolor } from 'react-native-gifted-charts';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';

type ChartPoint = { value: number; label: string };

type Props = {
    points: ChartPoint[];
    chartWidth: number;
    chartsReady: boolean;
};

export default function CashflowYearChart({ points, chartWidth, chartsReady }: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const innerWidth = Math.max(200, chartWidth - 28);
    const spacing = Math.max(22, (chartWidth - 28) / 14);
    const axisStyle = styles.chartAxis;

    return (
        <View style={styles.summaryCard}>
            <View style={styles.sparkHeader}>
                <Text style={styles.sparkTitle}>近一年結餘</Text>
                <Text style={styles.sparkHint}>每月收支差</Text>
            </View>
            {chartsReady ? (
                <LineChartBicolor
                    data={points}
                    width={innerWidth}
                    height={88}
                    spacing={spacing}
                    initialSpacing={4}
                    endSpacing={4}
                    color={colors.green}
                    colorNegative={colors.red}
                    thickness={2}
                    hideDataPoints
                    hideRules
                    hideYAxisText
                    yAxisThickness={0}
                    xAxisThickness={0}
                    yAxisLabelWidth={0}
                    labelsExtraHeight={4}
                    xAxisLabelTextStyle={axisStyle}
                />
            ) : (
                <View style={styles.sparkPlaceholder} />
            )}
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    summaryCard: {
        backgroundColor: colors.surfaceContainer,
        ...withContinuousRadius(RADIUS.md),
        padding: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        overflow: 'hidden',
    },
    sparkHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 4 },
    sparkTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
    sparkHint: { fontSize: 11, color: colors.textMuted },
    sparkPlaceholder: { height: 88 },
    chartAxis: { color: colors.textMuted, fontSize: 9 },
});