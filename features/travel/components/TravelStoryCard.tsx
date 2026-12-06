import React, { forwardRef, useMemo } from 'react';
import { View, Text, StyleSheet, TextProps } from 'react-native';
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

/** 邏輯畫布 9:16；截圖輸出 1080×1920 */
export const STORY_WIDTH = 360;
export const STORY_HEIGHT = 640;
export const STORY_CAPTURE_WIDTH = 1080;
export const STORY_CAPTURE_HEIGHT = 1920;

const TYPE = {
    title: 24,
    caption: 11,
} as const;

export type StoryStyleId = 'soft' | 'midnight' | 'sunset' | 'ocean';

export type StoryStyleOption = {
    id: StoryStyleId;
    name: string;
    desc: string;
    preview: [string, string, string];
};

export const STORY_STYLE_OPTIONS: StoryStyleOption[] = [
    {
        id: 'soft',
        name: '柔光回顧',
        desc: '杏粉與淡紫',
        preview: ['#FFF6F1', '#F6E6EA', '#EFE4F2'],
    },
    {
        id: 'midnight',
        name: '午夜極簡',
        desc: '墨色與香檳金',
        preview: ['#12100E', '#1C1814', '#3A2E22'],
    },
    {
        id: 'sunset',
        name: '暖陽旅途',
        desc: '赤陶與琥珀',
        preview: ['#FFF4E4', '#FFE4CC', '#F8D0B8'],
    },
    {
        id: 'ocean',
        name: '清澈海風',
        desc: '潟湖、沙與珊瑚',
        preview: ['#F3FBFA', '#E5F3EF', '#F6EDE3'],
    },
];

type StoryTheme = {
    gradient: [string, string, string];
    glowA: string;
    glowB: string;
    canvasBg: string;
    text: string;
    textMuted: string;
    accent: string;
    /** 花費排名：由深到淺，最多五名 */
    rankColors: readonly [string, string, string, string, string];
    glass: string;
    divider: string;
    pieColors: readonly string[];
};

const THEMES: Record<StoryStyleId, StoryTheme> = {
    soft: {
        gradient: ['#FFF6F1', '#F8EBE6', '#F3E4EF'],
        glowA: 'rgba(196, 107, 122, 0.16)',
        glowB: 'rgba(212, 164, 116, 0.18)',
        canvasBg: '#F6EDE8',
        text: '#3F2E2A',
        textMuted: '#8A736C',
        accent: '#B85C62',
        rankColors: ['#8C4548', '#A3565A', '#B85C62', '#D48986', '#E8B4AE'],
        glass: 'rgba(255,252,249,0.84)',
        divider: 'rgba(63, 46, 42, 0.12)',
        // 玫瑰 → 杏 → 紫 → 粉，明度接近
        pieColors: ['#C97B73', '#D4A574', '#C4A4C8', '#E3B7C4'],
    },
    midnight: {
        gradient: ['#12100E', '#1C1814', '#2A2118'],
        glowA: 'rgba(232, 201, 122, 0.16)',
        glowB: 'rgba(231, 163, 176, 0.10)',
        canvasBg: '#12100E',
        text: '#F6F1E7',
        textMuted: '#B5A898',
        accent: '#E8C97A',
        rankColors: ['#F6E2A8', '#E8C97A', '#D4B06A', '#C49A5A', '#A67C45'],
        glass: 'rgba(32, 28, 24, 0.88)',
        divider: 'rgba(246, 241, 231, 0.14)',
        // 香檳金、塵玫瑰、湖綠、淡紫，深底上仍可辨
        pieColors: ['#E8C97A', '#E7A3B0', '#7EB8B0', '#C9B8E8'],
    },
    sunset: {
        gradient: ['#FFF4E4', '#FFE6D2', '#F8D4C0'],
        glowA: 'rgba(224, 106, 47, 0.18)',
        glowB: 'rgba(224, 138, 150, 0.12)',
        canvasBg: '#FFF1E4',
        text: '#3D2415',
        textMuted: '#8C6852',
        accent: '#E06A2F',
        rankColors: ['#9A3412', '#C2410C', '#E06A2F', '#F08A4B', '#F4A574'],
        glass: 'rgba(255,250,245,0.82)',
        divider: 'rgba(61, 36, 21, 0.12)',
        // 赤陶、琥珀、珊瑚、黏土，避開螢光橘
        pieColors: ['#E08A4A', '#E7B15A', '#E08A96', '#C4784A'],
    },
    ocean: {
        gradient: ['#F3FBFA', '#E7F4F0', '#F6EFE6'],
        glowA: 'rgba(15, 118, 110, 0.14)',
        glowB: 'rgba(226, 176, 122, 0.20)',
        canvasBg: '#F3FBFA',
        text: '#14332F',
        textMuted: '#5E7A74',
        accent: '#0F766E',
        rankColors: ['#115E59', '#0F766E', '#148F88', '#2A9D96', '#5EBEB6'],
        glass: 'rgba(255,252,248,0.84)',
        divider: 'rgba(20, 51, 47, 0.12)',
        // 潟湖、沙金、珊瑚、海沫，不跟午夜搶藍色
        pieColors: ['#1A9A92', '#E2B07A', '#E08B78', '#8EC9B8'],
    },
};

const StoryText = (props: TextProps) => <Text allowFontScaling={false} {...props} />;

const rankInk = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const luminance = (r * 299 + g * 587 + b * 114) / 1000;
    return luminance > 170 ? '#1C1917' : '#FFFFFF';
};

/** 每日長條最高高度。不跟著剩餘空間長高，避免下半部過重。 */
const DAY_PLOT_MAX = 72;
/** 天數少時單欄寬度；多了就均分，避免六天以後超出卡片。 */
const DAY_COL_MAX = 72;
const DAY_TRACK_WIDTH = STORY_WIDTH - 16 * 2 - 12 * 2;

const RANK_COUNT_LABEL = ['', '一', '二', '三', '四', '五'] as const;

const storyRankTitle = (count: number) => {
    if (count <= 1) return '最大筆消費';
    return `花費前${RANK_COUNT_LABEL[count] ?? count}`;
};

const parseParts = (dateStr: string): { y: string; m: string; d: string } | null => {
    if (!dateStr) return null;
    if (/^\d{8}$/.test(dateStr)) {
        return { y: dateStr.slice(0, 4), m: dateStr.slice(4, 6), d: dateStr.slice(6, 8) };
    }
    const norm = dateStr.replace(/-/g, '/');
    const parts = norm.split('/');
    if (parts.length !== 3) return null;
    return {
        y: parts[0],
        m: parts[1].padStart(2, '0'),
        d: parts[2].padStart(2, '0'),
    };
};

/** 2026.06.11 – 06.23 */
const formatStoryRange = (start: string, end: string) => {
    const a = parseParts(start);
    const b = parseParts(end);
    if (!a || !b) return `${start} – ${end}`;
    return `${a.y}.${a.m}.${a.d} – ${b.m}.${b.d}`;
};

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
