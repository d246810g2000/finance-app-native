import React, { forwardRef, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { PieChart } from 'react-native-gifted-charts';
import { withContinuousRadius } from '../../../theme';
import { TravelProject } from '../../../services/travel/travelAggregate';
import {
    buildStoryCategories,
    buildStoryTopExpenses,
    buildTripDailySpend,
    formatStoryAmount,
    formatStoryDayAmount,
    formatStoryMonthDay,
    peakStoryDay,
    storyDayAxisLabel,
    storyRankDetail,
} from '../travelStory';
import {
    DAY_COL_MAX,
    DAY_PLOT_MAX,
    DAY_TRACK_WIDTH,
    formatStoryRange,
    rankInk,
    STORY_HEIGHT,
    STORY_WIDTH,
    StoryText,
    storyRankTitle,
    THEMES,
    TYPE,
    type StoryStyleId,
    type StoryTheme,
} from './travelStoryTheme';

export {
    STORY_WIDTH,
    STORY_HEIGHT,
    STORY_CAPTURE_WIDTH,
    STORY_CAPTURE_HEIGHT,
    STORY_STYLE_OPTIONS,
} from './travelStoryTheme';
export type { StoryStyleId, StoryStyleOption } from './travelStoryTheme';

export type StoryCategorySlice = {
    category: string;
    amount: number;
    color: string;
    pct: number;
    value: number;
};

interface TravelStoryCardProps {
    project: TravelProject;
    tripName: string;
    styleId?: StoryStyleId;
}

/**
 * Instagram Stories 分享卡（全繁中）
 * 區塊：Hero（含日均）→ 分類 → 前三筆 → 每日花費（吃掉剩餘高度）
 */
const TravelStoryCard = forwardRef<View, TravelStoryCardProps>(function TravelStoryCard(
    { project, tripName, styleId = 'soft' },
    ref,
) {
    const theme = THEMES[styleId] ?? THEMES.soft;
    const styles = useMemo(() => createStyles(theme), [theme]);
    const pieSlices: StoryCategorySlice[] = useMemo(
        () => buildStoryCategories(project.records).map((slice, index) => ({
            ...slice,
            color: theme.pieColors[index % theme.pieColors.length],
        })),
        [project.records, theme],
    );
    const pieChartData = useMemo(
        () => pieSlices.map((slice) => ({ value: slice.value, color: slice.color })),
        [pieSlices],
    );
    const topExpenses = useMemo(() => buildStoryTopExpenses(project.records), [project.records]);
    const tripDays = useMemo(
        () => buildTripDailySpend(project.records, project.startDate, project.endDate),
        [project.records, project.startDate, project.endDate],
    );
    const peakDay = peakStoryDay(tripDays);
    const showDaily = tripDays.length >= 2 && tripDays.some((day) => day.amount > 0);

    return (
        <View ref={ref} style={styles.canvas} collapsable={false}>
            <LinearGradient
                colors={[...theme.gradient]}
                locations={[0, 0.45, 1]}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={StyleSheet.absoluteFill}
            />

            <View style={[styles.glowTop, { backgroundColor: theme.glowA }]} />
            <View style={[styles.glowBottom, { backgroundColor: theme.glowB }]} />

            <View style={styles.inner}>
                <View style={styles.hero}>
                    <View style={styles.heroTop}>
                        <View style={styles.heroLeft}>
                            <View style={styles.eyebrow}>
                                <Ionicons name="airplane" size={12} color={theme.accent} />
                                <StoryText style={[styles.eyebrowText, { color: theme.accent }]}>旅行總結</StoryText>
                            </View>
                            <StoryText style={styles.tripName} numberOfLines={1}>{tripName}</StoryText>
                        </View>
                        <View style={styles.amountBlock}>
                            <StoryText style={styles.currency}>NT$</StoryText>
                            <StoryText
                                style={styles.heroAmount}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.6}
                            >
                                {formatStoryAmount(project.totalExpense)}
                            </StoryText>
                        </View>
                    </View>

                    <StoryText style={styles.dateLine} numberOfLines={1}>
                        {formatStoryRange(project.startDate, project.endDate)}
                        {'  ·  '}
                        {project.durationDays} 天
                        {'  ·  '}
                        日均 {formatStoryAmount(project.dailyAvg)}
                    </StoryText>
                </View>

                {pieSlices.length > 0 ? (
                    <View style={styles.glassCard}>
                        <StoryText style={styles.sectionLabel}>分類支出</StoryText>
                        <View style={styles.categoryRow}>
                            <PieChart
                                data={pieChartData}
                                donut
                                innerRadius={38}
                                radius={60}
                            />
                            <View style={styles.legend}>
                                {pieSlices.map((slice) => (
                                    <View key={`${slice.category}-${slice.amount}`} style={styles.legendItem}>
                                        <View style={[styles.legendDot, { backgroundColor: slice.color }]} />
                                        <StoryText style={styles.legendName} numberOfLines={1}>{slice.category}</StoryText>
                                        <StoryText style={styles.legendAmount}>{formatStoryAmount(slice.amount)}</StoryText>
                                        <StoryText style={styles.legendPct}>{slice.pct}%</StoryText>
                                    </View>
                                ))}
                            </View>
                        </View>
                    </View>
                ) : null}

                {topExpenses.length > 0 ? (
                    <View style={styles.glassCard}>
                        <StoryText style={styles.sectionLabel}>
                            {storyRankTitle(topExpenses.length)}
                        </StoryText>
                        {topExpenses.map((record, index) => {
                            const rankColor = theme.rankColors[Math.min(index, theme.rankColors.length - 1)];
                            const sliceColor = pieSlices.find((slice) => slice.category === record.category)?.color
                                ?? theme.textMuted;
                            const detail = storyRankDetail(record.category, record.label);
                            return (
                                <View
                                    key={record.key}
                                    style={[
                                        styles.rankRow,
                                        index === topExpenses.length - 1 ? styles.rankRowLast : null,
                                    ]}
                                >
                                    {topExpenses.length > 1 ? (
                                        <View style={[styles.rankBadge, { backgroundColor: rankColor }]}>
                                            <StoryText style={[styles.rankIndex, { color: rankInk(rankColor) }]}>
                                                {index + 1}
                                            </StoryText>
                                        </View>
                                    ) : null}
                                    <View style={[styles.rankDot, { backgroundColor: sliceColor }]} />
                                    <StoryText style={styles.rankCategory} numberOfLines={1}>
                                        {record.category}
                                    </StoryText>
                                    {detail ? (
                                        <StoryText style={styles.rankName} numberOfLines={1}>
                                            {detail}
                                        </StoryText>
                                    ) : (
                                        <View style={styles.rankName} />
                                    )}
                                    <StoryText style={styles.rankAmount}>
                                        {formatStoryAmount(record.amount)}
                                    </StoryText>
                                </View>
                            );
                        })}
                    </View>
                ) : null}

                {showDaily ? (
                    <View style={styles.glassCard}>
                        <View style={styles.sectionHead}>
                            <StoryText style={[styles.sectionLabel, styles.sectionLabelInline]}>每日花費</StoryText>
                            {peakDay ? (
                                <StoryText style={[styles.sectionHint, { color: theme.accent }]}>
                                    最高 {formatStoryMonthDay(peakDay.key)}
                                </StoryText>
                            ) : null}
                        </View>
                        <View style={styles.dayRow}>
                            {tripDays.map((day, index) => {
                                const isPeak = peakDay != null && day.amount === peakDay.amount && day.amount > 0;
                                const clustered = tripDays.length * DAY_COL_MAX <= DAY_TRACK_WIDTH;
                                const barHeight = day.amount <= 0 || !peakDay
                                    ? 3
                                    : Math.max(4, Math.round((day.amount / peakDay.amount) * DAY_PLOT_MAX));
                                return (
                                    <View
                                        key={day.key}
                                        style={[styles.dayCol, clustered ? styles.dayColCompact : styles.dayColFlex]}
                                    >
                                        <StoryText
                                            style={[styles.dayAmount, isPeak ? { color: theme.accent } : null]}
                                            numberOfLines={1}
                                            adjustsFontSizeToFit
                                            minimumFontScale={0.65}
                                        >
                                            {formatStoryDayAmount(day.amount, tripDays.length)}
                                        </StoryText>
                                        <View
                                            style={[
                                                styles.dayBar,
                                                {
                                                    height: barHeight,
                                                    width: clustered ? 18 : tripDays.length <= 10 ? 12 : 8,
                                                    borderRadius: Math.min(4, barHeight / 2),
                                                    backgroundColor: isPeak ? theme.accent : theme.pieColors[0],
                                                    opacity: day.amount <= 0 ? 0.28 : isPeak ? 1 : 0.45,
                                                },
                                            ]}
                                        />
                                        <StoryText
                                            style={[styles.dayLabel, isPeak ? { color: theme.accent } : null]}
                                            numberOfLines={1}
                                            adjustsFontSizeToFit
                                            minimumFontScale={0.65}
                                        >
                                            {storyDayAxisLabel(day, index, tripDays)}
                                        </StoryText>
                                    </View>
                                );
                            })}
                        </View>
                    </View>
                ) : (
                    <View style={styles.flexGap} />
                )}

                <View style={styles.footer}>
                    <Ionicons name="airplane" size={11} color={theme.textMuted} />
                    <StoryText style={styles.footerText}>財務管家</StoryText>
                </View>
            </View>
        </View>
    );
});

export default TravelStoryCard;

const createStyles = (theme: StoryTheme) =>
    StyleSheet.create({
        canvas: {
            width: STORY_WIDTH,
            height: STORY_HEIGHT,
            backgroundColor: theme.canvasBg,
            overflow: 'hidden',
        },
        glowTop: {
            position: 'absolute',
            top: -40,
            right: -30,
            width: 180,
            height: 180,
            borderRadius: 90,
        },
        glowBottom: {
            position: 'absolute',
            bottom: 40,
            left: -50,
            width: 160,
            height: 160,
            borderRadius: 80,
        },
        inner: {
            width: STORY_WIDTH,
            height: STORY_HEIGHT,
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 12,
            justifyContent: 'space-between',
        },
        hero: {
            marginBottom: 0,
        },
        heroTop: {
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
        },
        heroLeft: {
            flex: 1,
            minWidth: 0,
            marginRight: 12,
        },
        eyebrow: {
            flexDirection: 'row',
            alignItems: 'center',
            marginBottom: 2,
        },
        eyebrowText: {
            marginLeft: 6,
            fontSize: TYPE.caption,
            fontWeight: '700',
            letterSpacing: 0.8,
        },
        tripName: {
            fontSize: TYPE.title,
            fontWeight: '800',
            color: theme.text,
            letterSpacing: -0.4,
            marginBottom: 0,
            lineHeight: 28,
        },
        amountBlock: {
            alignItems: 'flex-end',
            maxWidth: '46%',
        },
        currency: {
            fontSize: 11,
            fontWeight: '700',
            color: theme.text,
            opacity: 0.45,
            letterSpacing: 0.4,
            lineHeight: 14,
        },
        heroAmount: {
            fontSize: 32,
            fontWeight: '900',
            color: theme.text,
            letterSpacing: -1,
            lineHeight: 34,
            includeFontPadding: false,
        },
        dateLine: {
            fontSize: 12,
            fontWeight: '600',
            color: theme.textMuted,
            letterSpacing: 0.1,
            lineHeight: 16,
            marginTop: 6,
        },
        glassCard: {
            backgroundColor: theme.glass,
            paddingVertical: 10,
            paddingHorizontal: 12,
            marginBottom: 0,
            ...withContinuousRadius(18),
            shadowColor: '#1A1A2E',
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.07,
            shadowRadius: 16,
            elevation: 3,
        },
        sectionHead: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 6,
        },
        sectionLabel: {
            fontSize: TYPE.caption,
            fontWeight: '700',
            color: theme.textMuted,
            letterSpacing: 0.6,
            marginBottom: 8,
        },
        sectionLabelInline: {
            marginBottom: 0,
        },
        sectionHint: {
            fontSize: TYPE.caption,
            fontWeight: '700',
            letterSpacing: 0.2,
        },
        categoryRow: {
            flexDirection: 'row',
            alignItems: 'center',
        },
        legend: {
            flex: 1,
            marginLeft: 12,
            minWidth: 0,
            justifyContent: 'center',
            gap: 8,
        },
        legendItem: {
            flexDirection: 'row',
            alignItems: 'center',
        },
        legendDot: {
            width: 8,
            height: 8,
            borderRadius: 4,
            marginRight: 6,
        },
        legendName: {
            flex: 1,
            fontSize: 13,
            fontWeight: '600',
            color: theme.text,
            minWidth: 0,
            lineHeight: 18,
        },
        legendAmount: {
            fontSize: 12,
            fontWeight: '700',
            color: theme.text,
            marginLeft: 6,
            letterSpacing: -0.2,
        },
        legendPct: {
            fontSize: 12,
            fontWeight: '700',
            color: theme.textMuted,
            width: 36,
            textAlign: 'right',
            marginLeft: 4,
        },
        rankRow: {
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: 28,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: theme.divider,
        },
        rankRowLast: {
            borderBottomWidth: 0,
        },
        rankBadge: {
            width: 18,
            height: 18,
            borderRadius: 9,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: 8,
        },
        rankIndex: {
            fontSize: 11,
            fontWeight: '800',
            lineHeight: 14,
        },
        rankDot: {
            width: 7,
            height: 7,
            borderRadius: 4,
            marginRight: 5,
        },
        rankCategory: {
            fontSize: 12,
            fontWeight: '700',
            color: theme.textMuted,
            lineHeight: 16,
            marginRight: 6,
            maxWidth: '38%',
        },
        rankName: {
            flex: 1,
            fontSize: 13,
            fontWeight: '600',
            color: theme.text,
            lineHeight: 16,
            marginRight: 8,
        },
        rankAmount: {
            fontSize: 14,
            fontWeight: '800',
            color: theme.text,
            letterSpacing: -0.3,
            lineHeight: 18,
        },
        flexGap: {
            flex: 1,
        },
        dayRow: {
            flexDirection: 'row',
            alignItems: 'flex-end',
            justifyContent: 'center',
            height: DAY_PLOT_MAX + 36,
        },
        dayCol: {
            height: '100%',
            alignItems: 'center',
            justifyContent: 'flex-end',
        },
        dayColCompact: {
            width: 72,
        },
        dayColFlex: {
            flex: 1,
            minWidth: 0,
        },
        dayAmount: {
            width: '100%',
            textAlign: 'center',
            fontSize: 11,
            fontWeight: '800',
            color: theme.textMuted,
            lineHeight: 14,
            marginBottom: 4,
        },
        dayBar: {
            minHeight: 3,
        },
        dayLabel: {
            width: '100%',
            textAlign: 'center',
            marginTop: 4,
            fontSize: 11,
            fontWeight: '700',
            color: theme.textMuted,
            lineHeight: 14,
        },
        footer: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            paddingTop: 2,
        },
        footerText: {
            marginLeft: 6,
            fontSize: TYPE.caption,
            fontWeight: '700',
            color: theme.textMuted,
            letterSpacing: 0.6,
        },
    });
