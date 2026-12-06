import React from 'react';
import PageChrome from './PageChrome';
import UnifiedDateNavigator from './UnifiedDateNavigator';
import DateRangeSelector from '../DateRangeSelector';

interface RangePageHeaderProps {
    startDate: Date;
    endDate: Date;
    onDateChange: (start: Date, end: Date) => void;
    subLabel?: string;
    zIndex?: number;
}

/** 分頁頂部「起訖區間」表頭：PageChrome + DateRangeSelector。 */
export function RangePageHeader({
    startDate,
    endDate,
    onDateChange,
    subLabel,
    zIndex,
}: RangePageHeaderProps) {
    return (
        <PageChrome zIndex={zIndex}>
            <DateRangeSelector
                startDate={startDate}
                endDate={endDate}
                onDateChange={onDateChange}
                subLabel={subLabel}
            />
        </PageChrome>
    );
}

interface MonthPageHeaderProps {
    dateLabel: string;
    subLabel?: string;
    onPrev: () => void;
    onNext: () => void;
    onCenterPress: () => void;
    zIndex?: number;
}

/** 分頁頂部「單月」表頭：PageChrome + UnifiedDateNavigator。 */
export function MonthPageHeader({
    dateLabel,
    subLabel,
    onPrev,
    onNext,
    onCenterPress,
    zIndex,
}: MonthPageHeaderProps) {
    return (
        <PageChrome zIndex={zIndex}>
            <UnifiedDateNavigator
                dateLabel={dateLabel}
                subLabel={subLabel}
                onPrev={onPrev}
                onNext={onNext}
                onCenterPress={onCenterPress}
            />
        </PageChrome>
    );
}
