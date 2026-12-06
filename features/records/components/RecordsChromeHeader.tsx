import React from 'react';
import PageChrome from '../../../components/layout/PageChrome';
import UnifiedDateNavigator from '../../../components/layout/UnifiedDateNavigator';
import { SearchFilters } from '../../../context/FinanceUIContext';
import { formatNumber } from '../../../utils/format';
import RecordsSearchActiveBanner from './RecordsSearchActiveBanner';
import RecordsViewModeDropdown from './RecordsViewModeDropdown';
import { RecordsViewMode } from './recordListTypes';

interface RecordsChromeHeaderProps {
    searchFilters: SearchFilters | null;
    dateLabel: string;
    balance: number;
    onNavPrev: () => void;
    onNavNext: () => void;
    onCalendarPress: () => void;
    onClearSearch: () => void;
    filteredCount: number;
    showModePicker: boolean;
    onCloseModePicker: () => void;
    viewMode: RecordsViewMode;
    onViewModeChange: (mode: RecordsViewMode) => void;
}

export default function RecordsChromeHeader({
    searchFilters,
    dateLabel,
    balance,
    onNavPrev,
    onNavNext,
    onCalendarPress,
    onClearSearch,
    filteredCount,
    showModePicker,
    onCloseModePicker,
    viewMode,
    onViewModeChange,
}: RecordsChromeHeaderProps) {
    return (
        <PageChrome zIndex={100}>
            {!searchFilters ? (
                <UnifiedDateNavigator
                    dateLabel={dateLabel}
                    subLabel={`TW$ ${formatNumber(balance)}`}
                    onPrev={onNavPrev}
                    onNext={onNavNext}
                    onCenterPress={onCalendarPress}
                />
            ) : (
                <RecordsSearchActiveBanner
                    filters={searchFilters}
                    resultCount={filteredCount}
                    onClear={onClearSearch}
                />
            )}

            <RecordsViewModeDropdown
                visible={showModePicker}
                viewMode={viewMode}
                onClose={onCloseModePicker}
                onSelect={(m) => {
                    onViewModeChange(m);
                    onCloseModePicker();
                }}
            />
        </PageChrome>
    );
}