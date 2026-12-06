import React, { memo } from 'react';
import { View } from 'react-native';
import EmptyState from '../../../components/ui/EmptyState';
import { ExpenseSpike, TransformedRecord } from '../../../types';
import BudgetHealthSection from './BudgetHealthSection';

export interface BudgetListFooterProps {
    showEmptyState: boolean;
    spikes: ExpenseSpike[];
    onSpikePress: (category: string, topTransactions: TransformedRecord[]) => void;
}

function BudgetListFooter({ showEmptyState, spikes, onSpikePress }: BudgetListFooterProps) {
    return (
        <View>
            {showEmptyState && (
                <EmptyState
                    icon="wallet-outline"
                    title="尚無預算設定且無支出"
                    description="點擊右上角 + 新增預算規則"
                />
            )}
            <BudgetHealthSection spikes={spikes} onSpikePress={onSpikePress} />
        </View>
    );
}

export default memo(BudgetListFooter);