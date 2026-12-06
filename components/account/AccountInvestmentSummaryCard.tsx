import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AppColors } from '../../theme';
import { formatNumber } from '../../utils/format';
import type { AccountInvestmentSummary } from '../../viewModels/accountInvestmentViewModel';

type Styles = Record<string, object>;

type Props = {
  summary: AccountInvestmentSummary;
  accountName: string;
  colors: AppColors;
  styles: Styles;
  onOpenInvestment?: (accountName: string) => void;
};

function AccountInvestmentSummaryCard({
  summary,
  accountName,
  colors,
  styles,
  onOpenInvestment,
}: Props) {
  return (
    <View style={styles.investmentSummaryCard}>
      <View style={styles.investmentSummaryHeader}>
        <View style={styles.investmentSummaryTitleWrap}>
          <Ionicons name="trending-up-outline" size={16} color={colors.primary} />
          <Text style={styles.investmentSummaryTitle}>投資摘要</Text>
        </View>
        {onOpenInvestment ? (
          <Pressable
            onPress={() => onOpenInvestment(accountName)}
            style={styles.investmentOpenButton}
            accessibilityRole="button"
            accessibilityLabel="查看此帳戶持股"
          >
            <Text style={styles.investmentOpenButtonText}>查看持股</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.primary} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.investmentMetricsRow}>
        <View style={styles.investmentMetric}>
          <Text style={styles.investmentMetricLabel}>持倉成本</Text>
          <Text style={styles.investmentMetricValue} selectable>
            ${formatNumber(summary.holdingCost)}
          </Text>
        </View>
        <View style={styles.investmentMetric}>
          <Text style={styles.investmentMetricLabel}>目前市值</Text>
          <Text style={styles.investmentMetricValue} selectable>
            {summary.marketValue === undefined ? '待估值' : `$${formatNumber(summary.marketValue)}`}
          </Text>
        </View>
      </View>
      <View style={styles.investmentPnlRow}>
        <Text style={styles.investmentMetricLabel}>未實現損益</Text>
        <Text
          style={[
            styles.investmentPnlValue,
            {
              color:
                summary.unrealizedPnl === undefined
                  ? colors.yellow
                  : summary.unrealizedPnl >= 0
                    ? colors.red
                    : colors.green,
            },
          ]}
          selectable
        >
          {summary.unrealizedPnl === undefined
            ? '—'
            : `${summary.unrealizedPnl >= 0 ? '+' : '-'}$${formatNumber(Math.abs(summary.unrealizedPnl))}`}
          {summary.unrealizedPnlPercent !== undefined
            ? `  ${summary.unrealizedPnlPercent >= 0 ? '+' : ''}${summary.unrealizedPnlPercent.toFixed(2)}%`
            : ''}
        </Text>
      </View>
      <Text style={styles.investmentSummaryHint}>
        {summary.status === 'partial_prices'
          ? `部分持股缺收盤價，已估值 ${summary.pricedPositionCount}/${summary.positionCount} 檔`
          : summary.status === 'missing_cost'
            ? '尚未建立可計算的持倉成本，暫無未實現損益'
            : summary.latestPriceDate
              ? `收盤價截至 ${summary.latestPriceDate.slice(0, 4)}/${summary.latestPriceDate.slice(4, 6)}/${summary.latestPriceDate.slice(6)}`
              : '未實現損益以最新收盤價估算，不代表實際賣出金額'}
      </Text>
    </View>
  );
}

export default memo(AccountInvestmentSummaryCard);
