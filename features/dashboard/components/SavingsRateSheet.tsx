import React from 'react';
import { Modal, Text, TouchableWithoutFeedback, useWindowDimensions, View } from 'react-native';
import { ScrollView as GHScrollView } from 'react-native-gesture-handler';
import { LineChartBicolor } from 'react-native-gifted-charts';
import { RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import SheetHeader from '../../../components/ui/SheetHeader';
import SheetHandle from '../../../components/ui/SheetHandle';
import BottomSheetGestureWrapper from '../../../components/ui/BottomSheetGestureWrapper';
import type { BottomSheetSwipe } from '../../../components/ui/useBottomSheetSwipe';
import PeriodCard from './PeriodCard';
import type { DashboardStyles } from './dashboardStyles';
import type { AssetPeriodHistory } from '../../../viewModels/assetViewModel';

export interface SavingsRateChart {
    points: any[];
    maxValue: number;
}

interface SavingsRateSheetProps {
    onClose: () => void;
    swipe: BottomSheetSwipe;
    styles: DashboardStyles;
    periods: AssetPeriodHistory[];
    rateChart: SavingsRateChart | null;
}

/** 首頁「現金結餘率趨勢」彈窗（雙色折線＋12 期結餘率明細）。 */
export default function SavingsRateSheet({
    onClose,
    swipe,
    styles,
    periods,
    rateChart,
}: SavingsRateSheetProps) {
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
                    style={[styles.modalSheet, { height: '80%' }, withContinuousRadius(RADIUS.xl)]}
                    header={(
                        <>
                            <SheetHandle />
                            <SheetHeader title="現金結餘率趨勢 (過去 12 期)" onClose={onClose} style={{ backgroundColor: 'transparent' }} />
                        </>
                    )}
                >
                    <GHScrollView
                        contentContainerStyle={styles.modalScrollContent}
                        onScroll={swipe.handleScroll}
                        scrollEventThrottle={swipe.scrollEventThrottle}
                    >
                        {/* Trend Chart (LineChartBicolor with dynamic red/green bars based on net amount) */}
                        {periods.length > 0 && (
                            <View style={styles.chartCard}>
                                <Text style={[typography.caption, styles.chartCardTitle, { color: colors.textMuted }]}>過去 12 期淨存額與現金結餘率</Text>
                                {rateChart && (
                                    <LineChartBicolor
                                        data={rateChart.points}
                                        maxValue={rateChart.maxValue}
                                        areaChart
                                        color={colors.green}
                                        colorNegative={colors.red}
                                        startFillColor={colors.green}
                                        endFillColor={colors.green}
                                        startFillColorNegative={colors.red}
                                        endFillColorNegative={colors.red}
                                        startOpacity={0.2}
                                        endOpacity={0.01}
                                        startOpacityNegative={0.2}
                                        endOpacityNegative={0.01}
                                        thickness={3}
                                        hideDataPoints={false}
                                        dataPointsRadius={3}
                                        scrollToEnd
                                        spacing={45}
                                        initialSpacing={20}
                                        endSpacing={50}
                                        rulesColor={colors.divider}
                                        yAxisThickness={0}
                                        xAxisThickness={0}
                                        width={windowWidth - 60}
                                        height={160}
                                        yAxisTextStyle={{ color: colors.textMuted, fontSize: 10 }}
                                    />
                                )}
                            </View>
                        )}

                        {/* List items ordered with newest period on top */}
                        {periods.map((data, index) => (
                            <PeriodCard key={index} data={data} showRate styles={styles} />
                        ))}
                    </GHScrollView>
                </BottomSheetGestureWrapper>
            </ModalBackdrop>
        </Modal>
    );
}
