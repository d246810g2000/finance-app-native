import { addDays, parseFormattedDate } from '../../utils/dateUtils';

/** 分享卡上的單日花費（key = YYYYMMDD） */
export type StoryDaySpend = {
    key: string;
    amount: number;
};

const dateKey = (date: Date): string => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
};

export const formatStoryAmount = (amount: number): string =>
    Math.round(Math.abs(amount)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** 欄位變窄時改用 12.4k，避免日期列的金額互相重疊 */
export const formatStoryDayAmount = (amount: number, dayCount: number): string => {
    const rounded = Math.round(Math.abs(amount));
    if (dayCount <= 8) return formatStoryAmount(rounded);
    if (rounded < 1000) return String(rounded);
    const k = rounded / 1000;
    if (k >= 100) return `${Math.round(k)}k`;
    const one = Math.round(k * 10) / 10;
    return Number.isInteger(one) ? `${one.toFixed(0)}k` : `${one}k`;
};

export const formatStoryMonthDay = (key: string): string =>
    `${Number(key.slice(4, 6))}.${key.slice(6, 8)}`;

/** 天數多時只標日期；跨月的第一天補上月份 */
export const storyDayAxisLabel = (day: StoryDaySpend, index: number, days: StoryDaySpend[]): string => {
    const month = day.key.slice(4, 6);
    const prev = index > 0 ? days[index - 1] : null;
    const monthChanged = !prev || prev.key.slice(4, 6) !== month;
    if (days.length <= 8 || index === 0 || monthChanged) {
        return formatStoryMonthDay(day.key);
    }
    return String(Number(day.key.slice(6, 8)));
};

type DatedAmount = {
    日期?: string;
    金額: number;
};

/**
 * 行程起迄日（含）的每日花費。窗口外的訂票日不補進長條，避免一行拉出幾個月。
 */
export function buildTripDailySpend(
    records: DatedAmount[],
    startDate: string,
    endDate: string,
): StoryDaySpend[] {
    const start = parseFormattedDate(startDate);
    const end = parseFormattedDate(endDate);
    const totals = new Map<string, number>();

    records.forEach((record) => {
        const date = parseFormattedDate(record['日期'] || '');
        if (Number.isNaN(date.getTime())) return;
        const key = dateKey(date);
        totals.set(key, (totals.get(key) || 0) + Math.abs(record['金額']));
    });

    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
        return Array.from(totals.entries())
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, amount]) => ({ key, amount: Math.round(amount) }));
    }

    const days: StoryDaySpend[] = [];
    let cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    let guard = 0;
    while (cursor.getTime() <= last.getTime() && guard < 400) {
        const key = dateKey(cursor);
        days.push({ key, amount: Math.round(totals.get(key) || 0) });
        cursor = addDays(cursor, 1);
        guard += 1;
    }
    // 超過約三週時拿掉 0 元日，避免長條金額擠在一起；短途仍保留休息日。
    if (days.length > 24) {
        const spending = days.filter((day) => day.amount > 0);
        if (spending.length >= 2) return spending;
    }
    return days;
}

type StoryCategoryRecord = {
    主類別?: string;
    子類別?: string;
    金額: number;
};

export type StoryCategory = {
    category: string;
    amount: number;
    pct: number;
    value: number;
};

type LabeledMain = {
    main: string;
    category: string;
    amount: number;
};

/**
 * 分享圖用的分類。某一主類別有八成以上來自同一子類別時，改顯示子類別
 * （例如居家生活裡只有住宿 → 住宿）。超過四類時，其餘併入「其他」。
 */
export function buildStoryCategories(records: StoryCategoryRecord[]): StoryCategory[] {
    const { slices } = planStoryCategories(records);
    const total = slices.reduce((sum, item) => sum + item.amount, 0);
    return slices.map((item) => ({
        category: item.category,
        amount: item.amount,
        value: item.amount,
        pct: total > 0 ? Math.round((item.amount / total) * 100) : 0,
    }));
}

/** 主類別 → 圓餅上的分類名，讓花費排名能對回同一塊。 */
export function storyCategoryByMain(records: StoryCategoryRecord[]): Map<string, string> {
    return planStoryCategories(records).byMain;
}

function planStoryCategories(records: StoryCategoryRecord[]): {
    slices: { category: string; amount: number }[];
    byMain: Map<string, string>;
} {
    const mains = new Map<string, { amount: number; subs: Map<string, number> }>();

    records.forEach((record) => {
        const main = record['主類別']?.trim() || '其他';
        const sub = record['子類別']?.trim() || '';
        const amount = Math.abs(record['金額']);
        const bucket = mains.get(main) ?? { amount: 0, subs: new Map<string, number>() };
        bucket.amount += amount;
        if (sub) bucket.subs.set(sub, (bucket.subs.get(sub) || 0) + amount);
        mains.set(main, bucket);
    });

    const labeled: LabeledMain[] = Array.from(mains.entries())
        .map(([main, bucket]) => ({
            main,
            category: displayCategoryName(main, bucket),
            amount: Math.round(bucket.amount),
        }))
        .filter((item) => item.amount > 0)
        .sort((a, b) => b.amount - a.amount);

    const byMain = new Map(labeled.map((item) => [item.main, item.category]));
    if (labeled.length <= 4) {
        return {
            slices: labeled.map(({ category, amount }) => ({ category, amount })),
            byMain,
        };
    }

    labeled.slice(3).forEach((item) => byMain.set(item.main, '其他'));
    return {
        slices: foldStoryCategories(labeled.map(({ category, amount }) => ({ category, amount }))),
        byMain,
    };
}

function displayCategoryName(
    main: string,
    bucket: { amount: number; subs: Map<string, number> },
): string {
    let topSub = '';
    let topAmount = 0;
    bucket.subs.forEach((amount, name) => {
        if (amount > topAmount) {
            topAmount = amount;
            topSub = name;
        }
    });
    if (topSub && bucket.amount > 0 && topAmount / bucket.amount >= 0.8) return topSub;
    return main;
}

function foldStoryCategories(labeled: { category: string; amount: number }[]) {
    const head = labeled.slice(0, 3).map((item) => ({ ...item }));
    const restAmount = labeled.slice(3).reduce((sum, item) => sum + item.amount, 0);
    const other = head.find((item) => item.category === '其他');
    if (other) other.amount += restAmount;
    else head.push({ category: '其他', amount: restAmount });
    return head;
}

type StoryRankRecord = {
    id?: string;
    描述?: string;
    商家?: string;
    子類別?: string;
    主類別?: string;
    金額: number;
};

export type StoryTopExpense = {
    key: string;
    label: string;
    /** 與圓餅圖相同的分類名 */
    category: string;
    amount: number;
};

const storyRankLabel = (record: StoryRankRecord): string => {
    if (record['描述']?.trim()) return record['描述'].trim();
    if (record['商家']?.trim()) return record['商家'].trim();
    if (record['子類別']?.trim()) return record['子類別'].trim();
    return record['主類別']?.trim() || '未命名';
};

/** 「住宿第1晚」這類拆晚記法，分享排名合併成一筆 */
function lodgingGroupKey(record: StoryRankRecord): string | null {
    const sub = record['子類別']?.trim() || '';
    const label = storyRankLabel(record);
    if (sub !== '住宿' && !/第\s*\d+\s*晚/.test(label)) return null;
    const stem = label.replace(/第\s*\d+\s*晚/g, '').replace(/\d+\s*晚/g, '').trim();
    return `lodging:${stem || sub || '住宿'}`;
}

export function buildStoryTopExpenses(records: StoryRankRecord[], limit = 5): StoryTopExpense[] {
    const byMain = storyCategoryByMain(records);
    const groups = new Map<string, { label: string; category: string; amount: number; nights: number; lodging: boolean }>();

    records.forEach((record, index) => {
        const lodgingKey = lodgingGroupKey(record);
        const key = lodgingKey ?? `row:${record.id || index}`;
        const amount = Math.abs(record['金額']);
        const category = byMain.get(record['主類別']?.trim() || '其他') ?? '其他';
        const existing = groups.get(key);
        if (!existing) {
            const raw = storyRankLabel(record);
            const stem = lodgingKey
                ? raw.replace(/第\s*\d+\s*晚/g, '').replace(/\d+\s*晚/g, '').trim() || '住宿'
                : raw;
            groups.set(key, { label: stem, category, amount, nights: 1, lodging: Boolean(lodgingKey) });
            return;
        }
        existing.amount += amount;
        existing.nights += 1;
    });

    return Array.from(groups.entries())
        .map(([key, group]) => ({
            key,
            label: group.lodging && group.nights > 1 ? `${group.label} ${group.nights} 晚` : group.label,
            category: group.category,
            amount: Math.round(group.amount),
        }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, limit);
}

/** 分類已含在名稱裡時，排名只補上後面的細節，避免「住宿 住宿 2 晚」。 */
export function storyRankDetail(category: string, label: string): string {
    if (!category || label === category) return '';
    if (label.startsWith(category)) {
        return label.slice(category.length).trim();
    }
    return label;
}

export function peakStoryDay(days: StoryDaySpend[]): StoryDaySpend | null {
    let best: StoryDaySpend | null = null;
    days.forEach((day) => {
        if (day.amount <= 0) return;
        if (!best || day.amount > best.amount) best = day;
    });
    return best;
}
