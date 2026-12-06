import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors } from '../../../theme';

interface RecordsListSectionHeaderProps {
    title: string;
}

export default function RecordsListSectionHeader({ title }: RecordsListSectionHeaderProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <View style={styles.sectionHeader}>
            <Text style={styles.sectionHeaderText}>{title}</Text>
        </View>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    sectionHeader: { backgroundColor: colors.surface, paddingHorizontal: 16, marginHorizontal: -16, paddingVertical: 8, marginTop: 6 },
    sectionHeaderText: { color: colors.onSurfaceVariant, fontWeight: '800', fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.5 },
});