import React from 'react';
import { Modal, Text, TouchableWithoutFeedback, useWindowDimensions, View } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { BarChart } from 'react-native-gifted-charts';
import { Ionicons } from '@expo/vector-icons';
import { RADIUS, SHADOWS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatInteger } from '../../../utils/format';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import SheetHeader from '../../../components/ui/SheetHeader';
import SheetHandle from '../../../components/ui/SheetHandle';
import BottomSheetGestureWrapper from '../../../components/ui/BottomSheetGestureWrapper';
import type { BottomSheetSwipe } from '../../../hooks/useBottomSheetSwipe';
import PeriodCard from './PeriodCard';
import type { DashboardStyles } from './dashboardStyles';
import type { AssetPeriodHistory } from '../assetViewModel';
import type { CashflowForecast } from '../../../services/goals/cashflowForecast';

export interface WealthProjection {
    monthlyCash: number;
    monthlyShare: number;
}

export interface BalanceComboChart {
    comboBarData: any[];
    comboLineData: any[];
    chartMaxValue: number;
}

interface BalanceTrendSheetProps {
    onClose: () => void;
    swipe: BottomSheetSwipe;
    styles: DashboardStyles;
    totalBalance: number;
    wealthProjection: WealthProjection | null;
    cashflowForecast?: CashflowForecast | null;
    periods: AssetPeriodHistory[];
    comboChart: BalanceComboChart | null;
}

/** 首頁「資產趨勢與未來預估」彈窗（圖表＋未來財富預估＋12 期明細）。 */
export default function BalanceTrendSheet({
    onClose,
    swipe,
    styles,
    totalBalance,
    wealthProjection,
    cashflowForecast = null,
    periods,
    comboChart,
}: BalanceTrendSheetProps) {
    const { colors, typography } = useAppTheme();
    const { width: windowWidth } = useWindowDimensions();

    return (
        <Modal visible animationType="none" transparent presentationStyle="overFullScreen">
            <ModalBackdrop colors={colors}>
                <TouchableWithoutFeedback onPress={onClose}>
                    <View style={{ flex: 1, width: '100%' }} />
                </TouchableWithoutFeedback>
                <BottomSheetGestureWrapper
                    swipe={swipe}
                    style={[styles.modalSheet, { height: '85%' }, withContinuousRadius(RADIUS.xl)]}
                    header={(
                        <>
                            <SheetHandle />
                            <SheetHeader title="資產趨勢與未來預估" onClose={onClose} style={{ backgroundColor: 'transparent' }} />
                        </>
                    )}
                >
                    <GHScrollView
                        contentContainerStyle={styles.modalScrollContent}
                        onScroll={swipe.handleScroll}
                        scrollEventThrottle={swipe.scrollEventThrottle}
                    >
                        {/* Future Wealth Projection Card */}
                        {wealthProjection ? (
                            <View style={styles.projectionCard}>
                                <View style={styles.projectionHeader}>
                                    <Ionicons name="sparkles-outline" size={18} color={colors.primary} style={styles.projectionIcon} />
                                    <Text style={{ ...typography.body, fontWeight: '800', color: colors.primary }}>未來財富預估</Text>
                                </View>
                                <Text style={[typography.bodySm, styles.projectionDesc, { color: colors.textSecondary }]}>
                                    起點是目前總餘額，成長用近 12 期<Text style={{ fontWeight: '700' }}>實際淨流</Text>
                                    {' '}
                                    <Text style={{ fontWeight: '700', color: wealthProjection.monthlyCash >= 0 ? colors.green : colors.red }}>${formatInteger(wealthProjection.monthlyCash)}</Text>
                                    ／月 推算（含家庭總額）：
                                </Text>

                                <View style={[styles.projectionGrid, SHADOWS.sm]}>
                                    <View style={styles.projectionCol}>
                                        <Text style={styles.projectionLabel}>半年後</Text>
                                        <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${formatInteger(totalBalance + wealthProjection.monthlyCash * 6)}</Text>
                                    </View>
                                    <View style={styles.projectionCol}>
                                        <Text style={styles.projectionLabel}>一年後</Text>
                                        <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${formatInteger(totalBalance + wealthProjection.monthlyCash * 12)}</Text>
                                    </View>
                                    <View style={styles.projectionColLast}>
                                        <Text style={styles.projectionLabel}>五年後</Text>
                                        <Text style={{ ...typography.body, fontWeight: '700', color: colors.textPrimary }}>${formatInteger(totalBalance + wealthProjection.monthlyCash * 60)}</Text>
                                    </View>
                                </View>

                                <Text style={[typography.bodySm, styles.projectionFoot, { color: colors.textMuted }]}>
                                    個人份額口徑：${formatInteger(wealthProjection.monthlyShare)}／月（共同專案與投資已折半，僅供對照）
                                </Text>
                            </View>
                        ) : null}

                        {cashflowForecast ? (
                            <View style={styles.projectionCard}>
                                <View style={styles.projectionHeader}>
                                    <Ionicons name="calendar-outline" size={18} color={colors.primary} style={styles.projectionIcon} />
                                    <Text style={{ ...typography.body, fontWeight: '800', color: colors.primary }}>未來六個月現金流（假設）</Text>
                                </View>
                                <Text style={[typography.bodySm, styles.projectionDesc, { color: colors.textSecondary }]}>
                                    起點為目前{cashflowForecast.assumptions.scopeLabel ? `（${cashflowForecast.assumptions.scopeLabel}）` : ''}帳面淨資產
                                    ${formatInteger(cashflowForecast.assumptions.startingBalance)}。
                                    假設每月收入 ${formatInteger(cashflowForecast.assumptions.avgMonthlyIncome)}
                                    、變動支出 ${formatInteger(cashflowForecast.assumptions.avgMonthlyVariableExpense)}
                                    、已確認固定 ${formatInteger(cashflowForecast.assumptions.confirmedFixedMonthly)}
                                    （近 {cashflowForecast.assumptions.sampleMonths || '—'} 個完整曆月
                                    {cashflowForecast.assumptions.sampleRangeLabel
                                        ? `：${cashflowForecast.assumptions.sampleRangeLabel}`
                                        : ''}
                                    ；與首頁日期區間無關；非投資報酬預測）
                                </Text>
                                {cashflowForecast.months.map((row) => (
                                    <View key={row.label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                                        <Text style={{ ...typography.bodySm, color: colors.textPrimary, fontWeight: '600' }}>{row.label}</Text>
                                        <Text style={{ ...typography.bodySm, color: row.net >= 0 ? colors.green : colors.red }}>
                                            淨 {row.net >= 0 ? '+' : ''}{formatInteger(row.net)}
                                        </Text>
                                        <Text style={{ ...typography.bodySm, color: colors.textPrimary, fontWeight: '700' }}>
                                            ${formatInteger(row.endBalance)}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        ) : null}

                        {periods.length > 0 && (
                            <View style={styles.chartCard}>
                                <Text style={[typography.caption, styles.chartCardTitle, { color: colors.textMuted }]}>過去 12 期資產與收支組合走勢</Text>

                                <View style={styles.modalLegendRow}>
                                    <View style={styles.modalLegendEntry}>
                                        <View style={[styles.legendDotRound, { backgroundColor: colors.primary }]} />
                                        <Text style={styles.modalLegendText}>資產折線</Text>
                                    </View>
                                    <View style={styles.modalLegendEntry}>
                                        <View style={[styles.legendDotSquare, { backgroundColor: colors.green }]} />
                                        <Text style={styles.modalLegendText}>收入</Text>
                                    </View>
                                    <View style={styles.modalLegendEntry}>
                                        <View style={[styles.legendDotSquare, { backgroundColor: colors.red }]} />
                                        <Text style={styles.modalLegendText}>支出</Text>
                                    </View>
                                </View>

                                {comboChart && (
                                    <BarChart
                                        data={comboChart.comboBarData}
                                        showLine
                                        lineData={comboChart.comboLineData}
                                        lineConfig={{
                                            color: colors.primary,
                                            thickness: 3,
                                            dataPointsColor: colors.primary,
                                            dataPointsRadius: 4,
                                            shiftX: 5,
                                            spacing: 34,
                                        }}
                                        maxValue={comboChart.chartMaxValue}
                                        barWidth={12}
                                        spacing={20}
                                        scrollToEnd
                                        initialSpacing={20}
                                        endSpacing={30}
                                        barBorderRadius={3}
                                        rulesColor={colors.divider}
                                        yAxisThickness={0}
                                        xAxisThickness={0}
                                        width={windowWidth - 60}
                                        height={160}
                                        yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                        xAxisLabelTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                    />
                                )}
                            </View>
                        )}

                        {periods.map((data, index) => (
                            <PeriodCard key={index} data={data} showRate={false} styles={styles} />
                        ))}
                    </GHScrollView>
                </BottomSheetGestureWrapper>
            </ModalBackdrop>
        </Modal>
    );
}
