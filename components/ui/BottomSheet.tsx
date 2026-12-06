import React, { useMemo } from 'react';
import { View, StyleSheet, ViewStyle, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import SheetHandle from './SheetHandle';

interface BottomSheetProps {
    children: React.ReactNode;
    style?: ViewStyle;
    contentStyle?: ViewStyle;
    showHandle?: boolean;
    maxHeight?: `${number}%` | number;
}

export default function BottomSheet({
    children,
    style,
    contentStyle,
    showHandle = true,
    maxHeight = '90%',
}: BottomSheetProps) {
    const { colors } = useAppTheme();
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const sheetMaxHeight = typeof maxHeight === 'string'
        ? windowHeight * (parseFloat(maxHeight) / 100)
        : maxHeight;

    return (
        <View
            style={[
                styles.sheet,
                { maxHeight: sheetMaxHeight, paddingBottom: insets.bottom + 16 },
                style,
            ]}
        >
            {showHandle ? <SheetHandle /> : null}
            <View style={[styles.content, contentStyle]}>
                {children}
            </View>
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    sheet: {
        width: '100%',
        backgroundColor: colors.surfaceContainer,
        ...withContinuousRadius(RADIUS.sheet),
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderTopLeftRadius: RADIUS.sheet,
        borderTopRightRadius: RADIUS.sheet,
        overflow: 'hidden',
    },
    content: {
        width: '100%',
    },
});
