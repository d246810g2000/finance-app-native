import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import SegmentedControl from './SegmentedControl';
import type { AppColors } from '../../theme';

/**
 * 帳戶範圍（全部／個人／共享）在首頁、健檢、投資三個分頁都是同一組語意，
 * 選項與型別集中在這裡，避免各分頁各自維護而不同步。
 */
export type AccountScope = 'all' | 'personal' | 'shared';

export const ACCOUNT_SCOPE_OPTIONS: {
    value: AccountScope;
    label: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
}[] = [
    { value: 'all', label: '全部', icon: 'apps-outline' },
    { value: 'personal', label: '個人', icon: 'person-outline' },
    { value: 'shared', label: '共享', icon: 'people-outline' },
];

interface AccountScopeSegmentedProps {
    value: AccountScope;
    onChange: (value: AccountScope) => void;
    colors?: AppColors;
    accessibilityLabel?: string;
}

export default function AccountScopeSegmented({
    value,
    onChange,
    colors,
    accessibilityLabel = '帳戶範圍篩選',
}: AccountScopeSegmentedProps) {
    return (
        <SegmentedControl
            options={ACCOUNT_SCOPE_OPTIONS}
            value={value}
            onChange={onChange}
            colors={colors}
            variant="filter"
            accessibilityLabel={accessibilityLabel}
        />
    );
}
