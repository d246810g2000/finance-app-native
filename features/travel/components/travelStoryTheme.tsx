/** 旅遊 Story 畫布尺寸與視覺主題。 */
import React from 'react';
import { Text, type TextProps } from 'react-native';

export const STORY_WIDTH = 360;
export const STORY_HEIGHT = 640;
export const STORY_CAPTURE_WIDTH = 1080;
export const STORY_CAPTURE_HEIGHT = 1920;

export const TYPE = {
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

export type StoryTheme = {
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

export const THEMES: Record<StoryStyleId, StoryTheme> = {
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

export const StoryText = (props: TextProps) => <Text allowFontScaling={false} {...props} />;

export const rankInk = (hex: string) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const luminance = (r * 299 + g * 587 + b * 114) / 1000;
    return luminance > 170 ? '#1C1917' : '#FFFFFF';
};

/** 每日長條最高高度。不跟著剩餘空間長高，避免下半部過重。 */
export const DAY_PLOT_MAX = 72;
/** 天數少時單欄寬度；多了就均分，避免六天以後超出卡片。 */
export const DAY_COL_MAX = 72;
export const DAY_TRACK_WIDTH = STORY_WIDTH - 16 * 2 - 12 * 2;

export const RANK_COUNT_LABEL = ['', '一', '二', '三', '四', '五'] as const;

export const storyRankTitle = (count: number) => {
    if (count <= 1) return '最大筆消費';
    return `花費前${RANK_COUNT_LABEL[count] ?? count}`;
};

export const parseParts = (dateStr: string): { y: string; m: string; d: string } | null => {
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
export const formatStoryRange = (start: string, end: string) => {
    const a = parseParts(start);
    const b = parseParts(end);
    if (!a || !b) return `${start} – ${end}`;
    return `${a.y}.${a.m}.${a.d} – ${b.m}.${b.d}`;
};

