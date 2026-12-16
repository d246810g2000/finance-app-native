import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatInteger, formatMoney } from '../../../utils/format';
import type { AdvanceSummary } from '../../../services/health/advanceService';
import type { InvestmentValuation } from '../../../services/investment/investmentValuationService';
import { formatValuationDate } from '../../../services/investment/investmentValuationService';
import type { NetWorthGrowth } from '../../../services/ledger/netWorthService';
import { QualityTile } from './HealthMetricTiles';

type Props = {
    advance: AdvanceSummary;
    netWorth: NetWorthGrowth | null;
    valuation: InvestmentValuation;
    onAdvancePress: () => void;
};

export default function AdvanceNetWorthRow({
    advance,
    netWorth,
    valuation,
    onAdvancePress,
}: Props) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(), []);

    if (advance.paidCount <= 0 && !netWorth) return null;

    const advanceHint = advance.outstanding >= 0
        ? `已墊 $${formatInteger(advance.paidTotal)} · 收回 $${formatInteger(advance.recoveredTotal)}${advance.oldestOutstandingDays !== null ? ` · 最久 ${advance.oldestOutstandingDays} 天` : ''}`
        : `收回比墊出多 $${formatInteger(Math.abs(advance.outstanding))}`;

    const netWorthLabel = valuation.hasHoldings && valuation.pricedCount > 0
        ? '淨資產（含市值）'
        : '帳面淨資產';
    const netWorthValue = netWorth
        ? formatMoney(
            valuation.hasHoldings && valuation.pricedCount > 0
                ? netWorth.end.netWorth + valuation.unrealizedPnl + valuation.pricedHeldBuyFees
                : netWorth.end.netWorth,
        )
        : '';
    // Net worth is a level, not a market move: keep it neutral so it never
    // contradicts the investment page's red-up/green-down convention.
    const netWorthValueColor = colors.textPrimary;
    const netWorthHintLines = netWorth
        ? [
            [
                netWorth.rate === null
                    ? '帳面成長 —'
                    : `${netWorth.rate >= 0 ? '+' : ''}${netWorth.rate.toFixed(1)}% 帳面成長`,
                valuation.hasHoldings && valuation.pricedCount > 0
                    ? `未實現 ${formatMoney(valuation.unrealizedPnl)}${formatValuationDate(valuation.asOfDate) ? `（${formatValuationDate(valuation.asOfDate)} 收盤）` : ''}`
                    : null,
            ].filter(Boolean).join(' · '),
            [
                valuation.hasHoldings && valuation.pricedCount > 0 && valuation.pricedHeldBuyFees > 0
                    ? `買進費 ${formatMoney(valuation.pricedHeldBuyFees)} 加回`
                    : null,
                valuation.unpricedCount > 0 ? `${valuation.unpricedCount} 檔缺價以成本計` : null,
                valuation.staleCount > 0 ? `${valuation.staleCount} 檔報價過期` : null,
                netWorth.isPartial ? '本月至今' : null,
            ].filter(Boolean).join(' · '),
        ].filter(Boolean)
        : [];
    const netWorthHint = netWorthHintLines.join('\n');

    return (
        <View style={styles.qualityGrid}>
            {advance.paidCount > 0 ? (
                <QualityTile
                    icon="swap-horizontal-outline"
                    label="代墊未回收"
                    value={`$${formatInteger(Math.abs(advance.outstanding))}`}
                    valueColor={advance.outstanding > 0 ? colors.yellow : colors.textMuted}
                    hint={advanceHint}
                    onPress={onAdvancePress}
                    colors={colors}
                />
            ) : null}
            {netWorth ? (
                <QualityTile
                    icon="trending-up-outline"
                    label={netWorthLabel}
                    value={netWorthValue}
                    valueColor={netWorthValueColor}
                    hint={netWorthHint}
                    colors={colors}
                />
            ) : null}
        </View>
    );
}

const createStyles = () => StyleSheet.create({
    qualityGrid: { flexDirection: 'row', gap: 8 },
});