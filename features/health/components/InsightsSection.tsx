import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { RADIUS, withContinuousRadius } from '../../../theme';
import type { HealthInsight } from '../../../services/health/financialHealthService';
import { formatMoney } from '../../../utils/format';
import { INSIGHT_BADGE } from './healthFormat';

type Props = {
  insights: HealthInsight[];
  openMonthLabel?: string | null;
  onPressInsight: (insight: HealthInsight) => void;
};

function severityColor(
  severity: HealthInsight['severity'],
  colors: ReturnType<typeof useAppTheme>['colors'],
): string {
  if (severity === 'danger') return colors.red;
  if (severity === 'warning') return colors.yellow;
  return colors.primary;
}

function formatDelta(deltaPct: number | null | undefined): string | null {
  if (deltaPct == null || Number.isNaN(deltaPct)) return null;
  const pct = deltaPct * 100;
  const arrow = pct > 0 ? '↑' : pct < 0 ? '↓' : '±';
  return `${arrow}${Math.abs(pct).toFixed(0)}%`;
}

export default function InsightsSection({
  insights,
  openMonthLabel,
  onPressInsight,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <View style={styles.section}>
      <Text style={styles.title}>本月值得注意</Text>
      {openMonthLabel ? <Text style={styles.subtitle}>{openMonthLabel}</Text> : null}

      {insights.length === 0 ? (
        <Text style={styles.empty}>本月尚無值得注意的項目</Text>
      ) : (
        insights.map((insight) => {
          const accent = severityColor(insight.severity, colors);
          const delta = formatDelta(insight.deltaPct);
          return (
            <Pressable
              key={insight.id}
              onPress={() => onPressInsight(insight)}
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
              accessibilityRole="button"
              accessibilityLabel={insight.title}
            >
              <View style={[styles.dot, { backgroundColor: accent }]} />
              <View style={styles.body}>
                <View style={styles.titleRow}>
                  <Text style={styles.cardTitle} numberOfLines={2}>{insight.title}</Text>
                  <Text style={[styles.badge, { color: accent }]}>
                    {INSIGHT_BADGE[insight.severity]}
                  </Text>
                </View>
                {insight.comparisonLabel ? (
                  <Text style={styles.meta} numberOfLines={1}>{insight.comparisonLabel}</Text>
                ) : null}
                <Text style={styles.detail} numberOfLines={3}>{insight.detail}</Text>
                <View style={styles.metrics}>
                  {insight.impactAmount != null && insight.impactAmount > 0 ? (
                    <Text style={styles.metric}>{formatMoney(insight.impactAmount)}</Text>
                  ) : null}
                  {delta ? <Text style={[styles.metric, { color: accent }]}>{delta}</Text> : null}
                </View>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.onSurfaceVariant} />
            </Pressable>
          );
        })
      )}
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    section: {
      marginTop: 16,
      gap: 8,
    },
    title: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.onSurface,
    },
    subtitle: {
      fontSize: 13,
      color: colors.onSurfaceVariant,
      marginTop: -4,
    },
    empty: {
      fontSize: 14,
      color: colors.onSurfaceVariant,
      paddingVertical: 8,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 14,
      backgroundColor: colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.outlineVariant,
      ...withContinuousRadius(RADIUS.lg),
    },
    cardPressed: {
      opacity: 0.88,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginTop: 4,
      alignSelf: 'flex-start',
    },
    body: {
      flex: 1,
      gap: 4,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 8,
    },
    cardTitle: {
      flex: 1,
      fontSize: 15,
      fontWeight: '600',
      color: colors.onSurface,
    },
    badge: {
      fontSize: 12,
      fontWeight: '600',
    },
    meta: {
      fontSize: 12,
      color: colors.onSurfaceVariant,
    },
    detail: {
      fontSize: 13,
      color: colors.onSurfaceVariant,
      lineHeight: 18,
    },
    metrics: {
      flexDirection: 'row',
      gap: 12,
      marginTop: 2,
    },
    metric: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.onSurface,
    },
  });
