import { useCallback, useState } from 'react';

type InitialDate = Date | (() => Date);

/**
 * 起訖日期狀態。各分頁只是預設區間不同（本月／本年／近 30 天），
 * 切換區間的邏輯完全一致，集中在這裡避免每個分頁各寫一份。
 */
export function useDateRange(
    initialStart: InitialDate,
    initialEnd: InitialDate,
    onChange?: (start: Date, end: Date) => void,
) {
    const [startDate, setStartDate] = useState(initialStart);
    const [endDate, setEndDate] = useState(initialEnd);

    const handleDateChange = useCallback((start: Date, end: Date) => {
        setStartDate(start);
        setEndDate(end);
        onChange?.(start, end);
    }, [onChange]);

    return { startDate, endDate, setStartDate, setEndDate, handleDateChange };
}
