import React, { memo, useMemo } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInLeft } from 'react-native-reanimated';
import { RADIUS } from '../../../theme';
import type { AppColors } from '../../../theme';
import type { AccountGroupForRatio } from './types';

interface AccountRatioPanelProps {
    groups: AccountGroupForRatio[];
    colors: AppColors;
    assetClassColors: Record<string, string>;
}

/** 資產／負債比例圖：用堆疊方塊呈現各資產類別佔比。 */
export const AccountRatioPanel = memo(function AccountRatioPanel({
    groups,
    colors,
    assetClassColors,
}: AccountRatioPanelProps) {
    const assetGroups = useMemo(
        () => groups.filter(g => g.category !== '負債' && Math.abs(g.totalBalance) > 0),
        [groups]
    );
    const totalAssets = useMemo(
        () => assetGroups.reduce((sum, g) => sum + Math.abs(g.totalBalance), 0),
        [assetGroups]
    );
    const liabilityGroup = useMemo(
        () => groups.find(g => g.category === '負債'),
        [groups]
    );
    const totalLiabilities = liabilityGroup ? Math.abs(liabilityGroup.totalBalance) : 0;
    const hasLiabilities = totalLiabilities > 0;
    const liabilityPercentage = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;
    const liabilityDisplayHeight = Math.min(Math.max(liabilityPercentage, 15), 90);

    return (
        <Animated.View entering={FadeInLeft.duration(300).springify().damping(15)} style={{ paddingHorizontal: 20, height: 420, flexDirection: 'row', width: '100%' }}>
            {hasLiabilities ? (
                <View style={{ flex: 0.8, justifyContent: 'flex-end', marginRight: 0 }}>
                    <View style={{
                        height: `${liabilityDisplayHeight}%`,
                        minHeight: 100,
                        backgroundColor: assetClassColors['負債'],
                        borderTopLeftRadius: RADIUS.sheet,
                        borderBottomLeftRadius: RADIUS.sheet,
                        padding: 16,
                        paddingTop: 24,
                        justifyContent: 'flex-start',
                    }}>
                        <Text style={{ color: colors.textPrimary, fontSize: 28, fontWeight: '800', opacity: 0.8, letterSpacing: -1, fontVariant: ['tabular-nums'] }} selectable>
                            {Math.round(liabilityPercentage)}%
                        </Text>
                        <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: '600', opacity: 0.6, marginTop: 4 }}>
                            負債
                        </Text>
                    </View>
                </View>
            ) : null}

            <View style={{
                flex: 2,
                borderTopLeftRadius: RADIUS.sheet,
                borderTopRightRadius: RADIUS.sheet,
                borderBottomRightRadius: RADIUS.sheet,
                borderBottomLeftRadius: hasLiabilities ? 0 : RADIUS.sheet,
                overflow: 'hidden',
                flexDirection: 'column',
            }}>
                {assetGroups.map(group => {
                    const percentage = totalAssets > 0 ? (Math.abs(group.totalBalance) / totalAssets) * 100 : 0;
                    if (percentage === 0) return null;
                    return (
                        <View key={`ratio-${group.category}`} style={{
                            height: `${percentage}%`,
                            backgroundColor: assetClassColors[group.category],
                            justifyContent: 'flex-start',
                            padding: 16,
                            paddingTop: 24,
                        }}>
                            {percentage > 12 ? (
                                <View>
                                    <Text style={{ color: colors.textPrimary, fontSize: 36, fontWeight: '800', opacity: 0.8, letterSpacing: -1, lineHeight: 38, fontVariant: ['tabular-nums'] }} selectable>
                                        {Math.round(percentage)}%
                                    </Text>
                                    <Text style={{ color: colors.textPrimary, fontSize: 13, fontWeight: '600', opacity: 0.7, marginTop: 2 }}>
                                        {group.category}
                                    </Text>
                                </View>
                            ) : (
                                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                                    <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '800', opacity: 0.8, fontVariant: ['tabular-nums'] }} selectable>
                                        {Math.round(percentage)}%
                                    </Text>
                                    <Text style={{ color: colors.textPrimary, fontSize: 12, fontWeight: '600', opacity: 0.7, paddingBottom: 1 }}>
                                        {group.category}
                                    </Text>
                                </View>
                            )}
                        </View>
                    );
                })}
            </View>
        </Animated.View>
    );
});

export default AccountRatioPanel;
