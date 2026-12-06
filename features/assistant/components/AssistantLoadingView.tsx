import React, { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors } from '../../../theme';

export default function AssistantLoadingView() {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <View style={styles.loadingWrap}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.loadingText}>正在載入交易資料…</Text>
        </View>
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
        loadingWrap: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
        },
        loadingText: {
            fontSize: 13,
            color: colors.textMuted,
        },
    });