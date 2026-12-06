import React, { memo, useMemo } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import AppPressable from '../../../components/ui/AppPressable';

export interface BudgetHeaderAddButtonProps {
    onPress: () => void;
}

function BudgetHeaderAddButton({ onPress }: BudgetHeaderAddButtonProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <AppPressable
            onPress={onPress}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={styles.headerAddBtn}
            pressedStyle={styles.headerAddBtnPressed}
            haptic="light"
            accessibilityRole="button"
            accessibilityLabel="新增預算"
        >
            <Ionicons name="add" size={26} color={colors.textPrimary} />
        </AppPressable>
    );
}

export default memo(BudgetHeaderAddButton);

const createStyles = (colors: AppColors) => StyleSheet.create({
    headerAddBtn: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceContainer,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        ...withContinuousRadius(20),
        ...Platform.select({
            android: { elevation: 1 },
            default: {},
        }),
    },
    headerAddBtnPressed: {
        opacity: 0.8,
        transform: [{ scale: 0.96 }],
    },
});