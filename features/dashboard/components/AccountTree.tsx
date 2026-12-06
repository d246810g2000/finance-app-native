import React, { memo, useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SHADOWS } from '../../../theme';
import type { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { formatNumber } from '../../../utils/format';
import type { DashboardStyles } from './dashboardStyles';
import type { AccountGroupData, AccountInfo, AccountSubGroupData } from './types';

// ─── Account Tree Sub-components (memoized for smooth expand/collapse) ───

const AccountRow = memo(function AccountRow({
    account,
    colors,
    styles,
    onPress,
}: {
    account: AccountInfo;
    colors: AppColors;
    styles: DashboardStyles;
    onPress: (name: string) => void;
}) {
    return (
        <Pressable
            onPress={() => onPress(account.name)}
            style={({ pressed }) => [styles.accountRow, pressed && styles.accountRowPressed]}
            accessibilityRole="button"
            accessibilityLabel={`${account.name}，餘額 ${formatNumber(Math.abs(account.balance))} 元`}
        >
            <View style={styles.accountNameWrap}>
                <Text style={styles.accountName} numberOfLines={1}>{account.name}</Text>
            </View>
            <View style={styles.accountAmountWrap}>
                <Text style={[styles.accountAmount, { color: account.balance >= 0 ? colors.green : colors.red }]}>
                    {account.balance < 0 ? '-' : ''}{formatNumber(Math.abs(account.balance))}
                </Text>
            </View>
        </Pressable>
    );
});

const AccountSubGroupCard = memo(function AccountSubGroupCard({
    subId,
    sub,
    accentColor,
    isExpanded,
    colors,
    styles,
    onToggle,
    onAccountPress,
}: {
    subId: string;
    sub: AccountSubGroupData;
    accentColor: string;
    isExpanded: boolean;
    colors: AppColors;
    styles: DashboardStyles;
    onToggle: (subId: string) => void;
    onAccountPress: (name: string) => void;
}) {
    return (
        <View style={[styles.subGroupCard, SHADOWS.sm]}>
            <View style={[styles.accentStrip, { backgroundColor: accentColor }]} />
            <Pressable
                onPress={() => onToggle(subId)}
                android_ripple={{ color: colors.statePressed, borderless: false }}
                style={({ pressed }) => [pressed && styles.subGroupHeaderPressed]}
                accessibilityRole="button"
                accessibilityLabel={`${subId}，合計 ${formatNumber(Math.abs(sub.totalBalance))} 元，${isExpanded ? '收起' : '展開'}帳戶`}
                accessibilityState={{ expanded: isExpanded }}
            >
                <View style={styles.subGroupHeader}>
                    <View style={styles.subGroupHeaderLeft}>
                        <View style={styles.subGroupIconCircle}>
                            <Ionicons name="wallet-outline" size={18} color={accentColor} />
                        </View>
                        <View style={styles.subGroupNameWrap}>
                            <Text style={[styles.subGroupName, { color: accentColor }]} numberOfLines={1}>
                                {subId}
                            </Text>
                            {!isExpanded && (
                                <Text style={styles.subGroupPreview} numberOfLines={1}>
                                    {sub.accounts.length > 0 ? sub.accounts.map(a => a.name).join('、') : '無帳戶'}
                                </Text>
                            )}
                        </View>
                    </View>
                    <View style={styles.amountAlignRight}>
                        <Text style={[styles.subGroupAmount, { color: accentColor }]}>
                            {sub.totalBalance >= 0 ? '' : '⊖ '}{formatNumber(Math.abs(sub.totalBalance))}
                        </Text>
                    </View>
                </View>
            </Pressable>

            {isExpanded && (
                <View style={styles.accountListWrap}>
                    <View style={styles.accountDivider} />
                    {sub.accounts.map(acc => (
                        <AccountRow
                            key={acc.name}
                            account={acc}
                            colors={colors}
                            styles={styles}
                            onPress={onAccountPress}
                        />
                    ))}
                </View>
            )}
        </View>
    );
});

interface AccountGroupCardProps {
    group: AccountGroupData;
    accentColor: string;
    expandedSubGroups: Record<string, boolean>;
    colors: AppColors;
    typography: ReturnType<typeof useAppTheme>['typography'];
    styles: DashboardStyles;
    onToggleGroup: (category: string) => void;
    onToggleSubGroup: (subId: string) => void;
    onAccountPress: (name: string) => void;
}

export const AccountGroupCard = memo(function AccountGroupCard({
    group,
    accentColor,
    expandedSubGroups,
    colors,
    typography: typo,
    styles,
    onToggleGroup,
    onToggleSubGroup,
    onAccountPress,
}: AccountGroupCardProps) {
    const uniqueCategories = useMemo(
        () => Array.from(new Set(group.accounts.map(a => a.originalCategory))).join('、'),
        [group.accounts]
    );

    return (
        <View>
            <View style={[
                styles.groupCard,
                { backgroundColor: group.isCollapsed ? colors.surfaceContainer : accentColor },
                group.isCollapsed && SHADOWS.sm,
            ]}>
                <Pressable
                    onPress={() => onToggleGroup(group.category)}
                    android_ripple={{ color: colors.statePressed, borderless: false, radius: 200 }}
                    style={({ pressed }) => [pressed && styles.groupCardPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`${group.category}，合計 ${formatNumber(Math.abs(group.totalBalance))} 元，${group.isCollapsed ? '展開' : '收起'}分類`}
                    accessibilityState={{ expanded: !group.isCollapsed }}
                >
                    <View style={styles.groupCardInner}>
                        <View style={styles.groupCardLeft}>
                            {group.isCollapsed ? (
                                <>
                                    <View style={styles.groupTitleRow}>
                                        <Text style={[typo.body, styles.groupTitle, { color: colors.textPrimary }]}>
                                            {group.category}
                                        </Text>
                                        {group.accounts.length > 0 && (
                                            <View style={styles.groupCountBadge}>
                                                <Text style={[styles.groupCountText, { color: accentColor }]}>
                                                    {group.accounts.length} 筆資產
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    {group.accounts.length > 0 && (
                                        <Text style={styles.groupSubtitle} numberOfLines={1}>{uniqueCategories}</Text>
                                    )}
                                </>
                            ) : (
                                <View style={styles.groupTitleRow}>
                                    <Text style={[typo.body, styles.groupTitle, { color: colors.textPrimary }]}>
                                        {group.category}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <View style={styles.amountAlignRight}>
                            <Text style={styles.groupAmount}>
                                {group.totalBalance >= 0 ? '' : '⊖ '}{formatNumber(Math.abs(group.totalBalance))}
                            </Text>
                        </View>
                    </View>
                </Pressable>
            </View>

            {!group.isCollapsed && group.subGroups.length > 0 && (
                <View style={styles.subGroupList}>
                    {group.subGroups.map(sub => {
                        const subId = `${group.category}-${sub.name}`;
                        const isSubExpanded = !!expandedSubGroups[subId];
                        return (
                            <AccountSubGroupCard
                                key={subId}
                                subId={subId}
                                sub={sub}
                                accentColor={accentColor}
                                isExpanded={isSubExpanded}
                                colors={colors}
                                styles={styles}
                                onToggle={onToggleSubGroup}
                                onAccountPress={onAccountPress}
                            />
                        );
                    })}
                </View>
            )}
        </View>
    );
});

export default AccountGroupCard;
