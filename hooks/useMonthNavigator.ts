import { useCallback, useState } from 'react';
import { shiftMonth } from '../services/financialHealthService';

/**
 * 月份導覽（上一期／下一期＋月份選擇器）在健檢與預算分頁共用。
 * shiftMonth 一律落在每月 1 號，避免 31 號換月時溢到下下個月。
 */
export function useMonthNavigator() {
    const [targetMonth, setTargetMonth] = useState(() => new Date());
    const [showMonthPicker, setShowMonthPicker] = useState(false);

    const monthLabel = `${targetMonth.getFullYear()}年 ${targetMonth.getMonth() + 1}月`;

    const goPrev = useCallback(() => setTargetMonth((date) => shiftMonth(date, -1)), []);
    const goNext = useCallback(() => setTargetMonth((date) => shiftMonth(date, 1)), []);
    const openMonthPicker = useCallback(() => setShowMonthPicker(true), []);
    const closeMonthPicker = useCallback(() => setShowMonthPicker(false), []);
    const selectMonth = useCallback((monthStart: Date) => {
        setTargetMonth(monthStart);
        setShowMonthPicker(false);
    }, []);

    return {
        targetMonth,
        monthLabel,
        showMonthPicker,
        goPrev,
        goNext,
        openMonthPicker,
        closeMonthPicker,
        selectMonth,
    };
}
