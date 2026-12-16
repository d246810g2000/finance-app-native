import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { formatDate, formatMoney, formatPercent, pnlColor } from '../investmentFormat';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatDecimal } from '../../../utils/format';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import SheetHeader from '../../../components/ui/SheetHeader';
import SheetHandle from '../../../components/ui/SheetHandle';
import BottomSheetGestureWrapper from '../../../components/ui/BottomSheetGestureWrapper';
import { useBottomSheetSwipe } from '../../../hooks/useBottomSheetSwipe';
import PositionDetailPanel from './PositionDetailPanel';
import { formatQuotePrice } from './investmentTablePrimitives';
import {
  PositionMover,
  StockPosition,
  StockRealizedTrade,
} from '../../../services/investment/portfolioService';
import { StockFee, StockTrade } from '../../../services/investment/stockTradeService';
import { InvestmentPnlRow } from '../investmentPnlViewModel';
import {
  groupIntegrityItemsBySeverity,
  type InvestmentIntegrityItem,
  type InvestmentIntegritySeverity,
} from '../../../services/investment/investmentDataIntegrityService';

type IntegrityRow =
  | { __type: 'header'; __key: string; severity: InvestmentIntegritySeverity; label: string; count: number }
  | { __type: 'item'; __key: string; item: InvestmentIntegrityItem };

type SheetRow =
  | PositionMover
  | StockPosition
  | StockTrade
  | StockFee
  | InvestmentIntegrityItem
  | IntegrityRow
  | string;

const INTEGRITY_BADGES: Record<InvestmentIntegritySeverity, { label: string; icon: keyof typeof Ionicons.glyphMap }> = {
  error: { label: '錯誤', icon: 'alert-circle-outline' },
  warning: { label: '警告', icon: 'warning-outline' },
  info: { label: '提示', icon: 'information-circle-outline' },
};

function buildIntegrityRows(
  items: readonly InvestmentIntegrityItem[],
  showInfo: boolean,
): IntegrityRow[] {
  const rows: IntegrityRow[] = [];
  groupIntegrityItemsBySeverity(items).forEach(group => {
    const visible = showInfo ? group.items : group.items.filter(item => item.severity !== 'info');
    if (visible.length === 0) return;
    rows.push({
      __type: 'header',
      __key: `group:${group.severity}`,
      severity: group.severity,
      label: group.label,
      count: visible.length,
    });
    visible.forEach(item => rows.push({ __type: 'item', __key: `item:${item.id}`, item }));
  });
  return rows;
}

export type InvestmentSheetContent =
  | { kind: 'movers'; title: string; items: PositionMover[] }
  | { kind: 'missingPrices'; title: string; items: StockPosition[]; statusLabel?: string }
  | { kind: 'syncErrors'; title: string; errors: string[] }
  | { kind: 'unmatchedFees'; title: string; fees: StockFee[] }
  | { kind: 'integrity'; title: string; items: InvestmentIntegrityItem[] }
  | { kind: 'monthTrades'; title: string; trades: StockTrade[] }
  | {
    kind: 'position';
    title: string;
    position: StockPosition;
    trades: StockTrade[];
    realized: StockRealizedTrade[];
    pnlMetrics?: InvestmentPnlRow;
  };

interface InvestmentDetailSheetProps {
  visible: boolean;
  content: InvestmentSheetContent | null;
  onClose: () => void;
}

const MoverListItem = memo(function MoverListItem({
  item,
  colors,
  styles,
}: {
  item: PositionMover;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {item.name}
          {item.symbol ? ` ${item.symbol}` : ''}
        </Text>
        <Text style={styles.rowMeta}>
          {item.previousClose.toFixed(2)} → {item.currentClose.toFixed(2)} · {formatDecimal(item.shares)} 股
        </Text>
      </View>
      <Text style={[styles.rowValue, { color: pnlColor(item.change, colors) }]} selectable>
        {formatMoney(item.change, true)}
        {'\n'}
        {formatPercent(item.changePercent, true)}
      </Text>
    </View>
  );
});

const PositionListItem = memo(function PositionListItem({
  item,
  colors,
  styles,
  statusLabel,
}: {
  item: StockPosition;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
  statusLabel?: string;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {item.name}
          {item.symbol ? ` ${item.symbol}` : ''}
        </Text>
        <Text style={styles.rowMeta}>
          {formatDecimal(item.shares)} 股 · 成本 ${item.averageCost.toFixed(2)} · {item.account}
          {item.latestPriceDate ? ` · 至 ${formatDate(item.latestPriceDate)}` : ''}
        </Text>
      </View>
      <Text style={[styles.rowValue, { color: colors.yellow }]}>
        {statusLabel || '缺收盤價'}
      </Text>
    </View>
  );
});

const StringListItem = memo(function StringListItem({
  item,
  styles,
}: {
  item: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowTitle} numberOfLines={3}>{item}</Text>
    </View>
  );
});

const FeeListItem = memo(function FeeListItem({
  item,
  colors,
  styles,
}: {
  item: StockFee;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {formatDate(item.date)} · {item.account}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={2}>
          {item.note.trim() ? item.note.replace(/\s+/g, ' ').trim() : '無備註，無法配對到同日交易'}
        </Text>
      </View>
      <Text style={[styles.rowValue, { color: colors.yellow }]} selectable>
        {formatMoney(item.amount)}
      </Text>
    </View>
  );
});

const IntegrityListItem = memo(function IntegrityListItem({
  item,
  colors,
  styles,
}: {
  item: InvestmentIntegrityItem;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
}) {
  const [showSource, setShowSource] = useState(false);
  const badgeColor = item.severity === 'error'
    ? colors.red
    : item.severity === 'warning'
      ? colors.yellow
      : colors.textMuted;
  const badge = INTEGRITY_BADGES[item.severity];
  const meta = [
    item.date ? formatDate(item.date) : '',
    item.account,
    item.symbol,
    item.amount !== undefined ? formatMoney(item.amount) : '',
  ].filter(Boolean).join(' · ');

  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <View style={styles.integrityTitleRow}>
          <Ionicons name={badge.icon} size={14} color={badgeColor} />
          <Text style={[styles.integrityBadge, { color: badgeColor }]}>{badge.label}</Text>
          <Text style={styles.rowTitle} numberOfLines={1}>{item.title}</Text>
        </View>
        {meta ? <Text style={styles.rowMeta}>{meta}</Text> : null}
        <Text style={styles.rowMeta} numberOfLines={2}>{item.detail}</Text>
        {item.note ? (
          <Text style={styles.rowMeta} numberOfLines={2}>
            備註：{item.note.replace(/\s+/g, ' ').trim()}
          </Text>
        ) : null}
        <Text style={[styles.integrityNextStep, { color: colors.primary }]}>
          下一步：{item.nextStep}
        </Text>
        {item.sourceIds.length > 0 ? (
          <>
            <Pressable
              onPress={() => setShowSource(value => !value)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityState={{ expanded: showSource }}
              accessibilityLabel={`${showSource ? '隱藏' : '顯示'}${item.title}的技術資訊`}
              style={styles.techToggle}
            >
              <Text style={styles.techToggleText}>
                {showSource ? '隱藏技術資訊' : '技術資訊'}
              </Text>
              <Ionicons
                name={showSource ? 'chevron-up' : 'chevron-down'}
                size={12}
                color={colors.textMuted}
              />
            </Pressable>
            {showSource ? (
              <Text style={styles.rowMeta} selectable>
                來源：{item.sourceIds.join(', ')}
              </Text>
            ) : null}
          </>
        ) : null}
      </View>
    </View>
  );
});

const IntegrityGroupHeader = memo(function IntegrityGroupHeader({
  label,
  count,
  severity,
  colors,
  styles,
}: {
  label: string;
  count: number;
  severity: InvestmentIntegritySeverity;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
}) {
  const badge = INTEGRITY_BADGES[severity];
  const color = severity === 'error'
    ? colors.red
    : severity === 'warning'
      ? colors.yellow
      : colors.textMuted;
  return (
    <View style={styles.integrityGroupHeader}>
      <Ionicons name={badge.icon} size={14} color={color} />
      <Text style={[styles.integrityGroupLabel, { color }]}>
        {label} · {count} 項
      </Text>
    </View>
  );
});

const TradeListItem = memo(function TradeListItem({
  item,
  colors,
  styles,
}: {
  item: StockTrade;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
}) {
  const isCorporateAction = Boolean(item.corporateAction);
  const isBuy = item.side === 'buy';
  const priceLabel = isCorporateAction
    ? '—'
    : isBuy
      ? (item.purchasePrice ? `$${item.purchasePrice.toFixed(2)}` : '—')
      : (item.costPrice && item.salePrice
        ? `$${item.costPrice.toFixed(2)}→$${item.salePrice.toFixed(2)}`
        : '—');

  return (
    <View style={styles.row}>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {isCorporateAction ? '配股' : isBuy ? '買入' : '賣出'}
          {' · '}
          {formatDate(item.date)}
        </Text>
        <Text style={styles.rowMeta}>
          {formatDecimal(item.shares)} 股 · {priceLabel} · {item.ownership === 'shared' ? '共享' : '個人'}
          {item.fee ? ` · 費 ${formatMoney(item.fee)}` : ''}
        </Text>
      </View>
      <Text style={[styles.rowValue, {
        color: isCorporateAction ? colors.yellow : isBuy ? colors.red : colors.green,
      }]}>
        {isCorporateAction ? '零成本' : formatMoney(item.amount, !isBuy)}
      </Text>
    </View>
  );
});

export default function InvestmentDetailSheet({
  visible,
  content,
  onClose,
}: InvestmentDetailSheetProps) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const insets = useSafeAreaInsets();
  const swipe = useBottomSheetSwipe(onClose, visible, { disableSheetSwipe: true });
  const [showInfo, setShowInfo] = useState(false);
  useEffect(() => {
    setShowInfo(false);
  }, [content]);

  const subtitle = useMemo(() => {
    if (!content) return undefined;
    if (content.kind === 'position') {
      const price = content.position.latestPrice !== undefined
        ? formatQuotePrice(content.position.latestPrice)
        : '缺收盤價';
      return `${price} · ${formatDecimal(content.position.shares)} 股`;
    }
    if (content.kind === 'monthTrades') {
      return `${content.trades.length} 筆交易`;
    }
    if (content.kind === 'unmatchedFees') {
      return `${content.fees.length} 筆 · ${formatMoney(content.fees.reduce((sum, fee) => sum + fee.amount, 0))}`;
    }
    if (content.kind === 'syncErrors') {
      return `${content.errors.length} 則訊息`;
    }
    if (content.kind === 'integrity') {
      const errors = content.items.filter(item => item.severity === 'error').length;
      const warnings = content.items.filter(item => item.severity === 'warning').length;
      const infos = content.items.filter(item => item.severity === 'info').length;
      return [
        `${content.items.length} 項`,
        `${errors} 錯誤`,
        `${warnings} 警告`,
        infos > 0 ? `${infos} 提示` : '',
      ].filter(Boolean).join(' · ');
    }
    return `${content.items.length} 項`;
  }, [content]);

  const positionSections = useMemo(() => {
    if (!content || content.kind !== 'position') return null;
    const buys = content.trades.filter(trade => trade.side === 'buy');
    const sells = content.realized;
    return { buys, sells };
  }, [content]);

  const listData = useMemo<SheetRow[]>(() => {
    if (!content) return [];
    if (content.kind === 'movers') return content.items;
    if (content.kind === 'missingPrices') return content.items;
    if (content.kind === 'syncErrors') return content.errors;
    if (content.kind === 'unmatchedFees') return content.fees;
    if (content.kind === 'monthTrades') return content.trades;
    if (content.kind === 'integrity') return buildIntegrityRows(content.items, showInfo);
    return [];
  }, [content, showInfo]);

  const isIntegrity = content?.kind === 'integrity';
  const integrityInfoCount = isIntegrity
    ? content.items.filter(item => item.severity === 'info').length
    : 0;
  const hasIntegrityErrorsOrWarnings = isIntegrity
    ? content.items.some(item => item.severity !== 'info')
    : false;

  const renderItem = useCallback(({ item }: { item: SheetRow }) => {
    if (typeof item === 'string') {
      return <StringListItem item={item} styles={styles} />;
    }
    if (typeof item === 'object' && '__type' in item) {
      if (item.__type === 'header') {
        return (
          <IntegrityGroupHeader
            label={item.label}
            count={item.count}
            severity={item.severity}
            colors={colors}
            styles={styles}
          />
        );
      }
      return <IntegrityListItem item={item.item} colors={colors} styles={styles} />;
    }
    if (content?.kind === 'monthTrades') {
      return <TradeListItem item={item as StockTrade} colors={colors} styles={styles} />;
    }
    if (content?.kind === 'unmatchedFees') {
      return <FeeListItem item={item as StockFee} colors={colors} styles={styles} />;
    }
    if (content?.kind === 'movers') {
      return <MoverListItem item={item as PositionMover} colors={colors} styles={styles} />;
    }
    return (
      <PositionListItem
        item={item as StockPosition}
        colors={colors}
        styles={styles}
        statusLabel={content?.kind === 'missingPrices' ? content.statusLabel : undefined}
      />
    );
  }, [colors, content, styles]);

  const keyExtractor = useCallback((item: SheetRow, index: number) => {
    if (typeof item === 'string') return `text-${index}`;
    if ('__type' in item) return item.__key;
    return item.id ? item.id : `row-${index}`;
  }, []);

  if (!content) return null;

  return (
    <Modal visible={visible} animationType="none" transparent presentationStyle="overFullScreen">
      <ModalBackdrop colors={colors}>
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.dismissArea} />
        </TouchableWithoutFeedback>
        <BottomSheetGestureWrapper
          swipe={swipe}
          style={[styles.container, { paddingBottom: insets.bottom + 16, maxHeight: '85%' }]}
          header={(
            <>
              <SheetHandle />
              <SheetHeader title={content.title} subtitle={subtitle} onClose={onClose} />
            </>
          )}
        >
          {content.kind === 'position' && positionSections ? (
            <ScrollView
              style={styles.positionScroll}
              contentContainerStyle={styles.positionBody}
              onScroll={swipe.handleScroll}
              scrollEventThrottle={swipe.scrollEventThrottle}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              <PositionDetailPanel
                position={content.position}
                buys={positionSections.buys}
                sells={positionSections.sells}
                pnlMetrics={content.pnlMetrics}
              />
            </ScrollView>
          ) : (
            <View style={styles.listWrap}>
              <FlashList
                data={listData}
                renderItem={renderItem}
                keyExtractor={keyExtractor}
                getItemType={(item) => (
                  typeof item === 'object' && '__type' in item ? `integrity-${item.__type}` : content.kind
                )}
                onScroll={swipe.handleScroll}
                scrollEventThrottle={swipe.scrollEventThrottle}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={isIntegrity ? (
                  <View style={styles.integrityIntro}>
                    <Text style={styles.integrityIntroText}>
                      配對＝用同一天、同備註把交易與手續費連起來；每項都可展開技術資訊追到原始帳務紀錄。
                    </Text>
                    {integrityInfoCount > 0 ? (
                      <Pressable
                        onPress={() => setShowInfo(value => !value)}
                        style={({ pressed }) => [
                          styles.infoToggle,
                          showInfo && { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
                          pressed && styles.infoTogglePressed,
                        ]}
                        accessibilityRole="button"
                        accessibilityState={{ selected: showInfo }}
                        accessibilityLabel={`${showInfo ? '隱藏' : '顯示'} ${integrityInfoCount} 項提示`}
                      >
                        <Text style={[styles.infoToggleText, showInfo && { color: colors.primary }]}>
                          {showInfo ? `隱藏 ${integrityInfoCount} 項提示` : `顯示 ${integrityInfoCount} 項提示`}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                ListEmptyComponent={(
                  <Text style={styles.emptyText}>
                    {isIntegrity && !hasIntegrityErrorsOrWarnings && integrityInfoCount > 0
                      ? `沒有錯誤或警告；另有 ${integrityInfoCount} 項提示`
                      : '沒有可顯示的項目'}
                  </Text>
                )}
              />
            </View>
          )}
        </BottomSheetGestureWrapper>
      </ModalBackdrop>
    </Modal>
  );
}

const createStyles = (
  colors: AppColors,
  typography: ReturnType<typeof useAppTheme>['typography'],
) => StyleSheet.create({
  dismissArea: { flex: 1 },
  container: {
    backgroundColor: colors.surfaceContainerHigh,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    overflow: 'hidden',
  },

  listWrap: { flex: 1, minHeight: 200 },
  listContent: { paddingHorizontal: 16, paddingBottom: 12 },
  positionScroll: { flex: 1 },
  positionBody: { paddingHorizontal: 16, paddingBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineVariant,
  },
  rowMain: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: colors.onSurface },
  rowMeta: {
    marginTop: 2,
    fontSize: 11,
    color: colors.onSurfaceVariant,
    fontVariant: ['tabular-nums'],
  },
  rowValue: {
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  integrityTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  integrityBadge: { fontSize: 12, fontWeight: '800' },
  integrityNextStep: {
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '700',
  },
  techToggle: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    minHeight: 28,
  },
  techToggleText: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
  integrityIntro: { paddingTop: 4, paddingBottom: 10, gap: 8 },
  integrityIntroText: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.onSurfaceVariant,
  },
  infoToggle: {
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.outlineVariant,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  infoTogglePressed: { opacity: 0.8 },
  infoToggleText: { fontSize: 12, fontWeight: '700', color: colors.onSurfaceVariant },
  integrityGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingTop: 12,
    paddingBottom: 4,
  },
  integrityGroupLabel: { fontSize: 12, fontWeight: '800' },
  emptyText: { fontSize: 13, color: colors.textMuted, paddingVertical: 24, textAlign: 'center' },
});
