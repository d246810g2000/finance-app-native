import {
    buildStoryCategories,
    buildStoryTopExpenses,
    buildTripDailySpend,
    storyRankDetail,
    formatStoryDayAmount,
    formatStoryMonthDay,
    peakStoryDay,
    storyDayAxisLabel,
} from '../features/travel/travelStory';

describe('travelStory', () => {
    it('fills each trip day and skips bookings outside the window', () => {
        const days = buildTripDailySpend(
            [
                { 日期: '2026/06/01', 金額: -18000 },
                { 日期: '2026/06/11', 金額: -8200 },
                { 日期: '2026/06/13', 金額: -1500 },
                { 日期: '2026/06/13', 金額: -500 },
            ],
            '2026/06/11',
            '2026/06/14',
        );

        expect(days.map((d) => d.key)).toEqual(['20260611', '20260612', '20260613', '20260614']);
        expect(days.map((d) => d.amount)).toEqual([8200, 0, 2000, 0]);
        expect(peakStoryDay(days)?.key).toBe('20260611');
    });

    it('compacts daily amounts once the columns get narrow', () => {
        expect(formatStoryDayAmount(12400, 6)).toBe('12,400');
        expect(formatStoryDayAmount(12400, 10)).toBe('12.4k');
        expect(formatStoryDayAmount(18000, 10)).toBe('18k');
        expect(formatStoryDayAmount(800, 10)).toBe('800');
    });

    it('drops zero days when the trip is longer than the chart can label', () => {
        const days = buildTripDailySpend(
            [
                { 日期: '2026/06/01', 金額: -1000 },
                { 日期: '2026/06/20', 金額: -2000 },
            ],
            '2026/06/01',
            '2026/06/30',
        );
        expect(days.map((d) => d.key)).toEqual(['20260601', '20260620']);
    });

    it('renames a main category when one subcategory dominates it', () => {
        const slices = buildStoryCategories([
            { 主類別: '居家生活', 子類別: '住宿', 金額: -3647 },
            { 主類別: '餐飲食品', 子類別: '午餐', 金額: -1865 },
            { 主類別: '餐飲食品', 子類別: '晚餐', 金額: -400 },
            { 主類別: '餐飲食品', 子類別: '飲料', 金額: -158 },
            { 主類別: '運輸交通', 子類別: '火車', 金額: -1006 },
            { 主類別: '運輸交通', 子類別: '租汽車', 金額: -600 },
            { 主類別: '休閒娛樂', 子類別: '展覽', 金額: -200 },
            { 主類別: '汽機車', 子類別: '油錢', 金額: -64 },
        ]);

        expect(slices.map((slice) => slice.category)).toEqual(['住宿', '餐飲食品', '運輸交通', '其他']);
        expect(slices[0].amount).toBe(3647);
        expect(slices[3].amount).toBe(264);
    });

    it('merges split lodging nights and leaves other hotels separate', () => {
        const yilan = buildStoryTopExpenses([
            { 描述: '住宿第1晚', 主類別: '居家生活', 子類別: '住宿', 金額: -1824 },
            { 描述: '住宿第2晚', 主類別: '居家生活', 子類別: '住宿', 金額: -1823 },
            { 描述: '蘭城晶英烤鴨', 主類別: '餐飲食品', 子類別: '午餐', 金額: -1475 },
            { 描述: '喜互惠烤肉', 主類別: '餐飲食品', 子類別: '晚餐', 金額: -400 },
            { 描述: '車票來回', 主類別: '運輸交通', 子類別: '火車', 金額: -1006 },
            { 描述: '租車', 主類別: '運輸交通', 子類別: '租汽車', 金額: -600 },
        ]);
        expect(yilan.slice(0, 3).map((item) => item.label)).toEqual(['住宿 2 晚', '蘭城晶英烤鴨', '車票來回']);
        expect(yilan.slice(0, 3).map((item) => item.category)).toEqual(['住宿', '餐飲食品', '運輸交通']);
        expect(yilan[0].amount).toBe(3647);
        expect(storyRankDetail('住宿', '住宿 2 晚')).toBe('2 晚');
        expect(storyRankDetail('餐飲食品', '蘭城晶英烤鴨')).toBe('蘭城晶英烤鴨');

        const hotels = buildStoryTopExpenses([
            { 描述: '東橫 INN', 子類別: '住宿', 金額: -1072 },
            { 描述: '楓之宿', 子類別: '住宿', 金額: -2000 },
        ]);
        expect(hotels.map((item) => item.label)).toEqual(['楓之宿', '東橫 INN']);
    });

    it('keeps the share ranking to five items', () => {
        const top = buildStoryTopExpenses(
            [900, 800, 700, 600, 500, 100].map((amount, index) => ({
                id: String(index),
                描述: `項目${index}`,
                子類別: '午餐',
                金額: -amount,
            })),
        );
        expect(top).toHaveLength(5);
        expect(top.map((item) => item.amount)).toEqual([900, 800, 700, 600, 500]);
    });

    it('marks the first day of a new month on a long trip', () => {
        const days = buildTripDailySpend([], '2025/12/28', '2026/01/06');
        expect(days).toHaveLength(10);
        expect(formatStoryMonthDay(days[0].key)).toBe('12.28');
        expect(storyDayAxisLabel(days[0], 0, days)).toBe('12.28');
        expect(storyDayAxisLabel(days[1], 1, days)).toBe('29');
        expect(storyDayAxisLabel(days[4], 4, days)).toBe('1.01');
    });
});
