import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import { RecordsViewMode } from './recordListTypes';

const VIEW_MODES: RecordsViewMode[] = ['day', 'week', 'month', 'year'];

const viewModeLabel = (m: RecordsViewMode) =>
    m === 'day' ? '按日檢視' : m === 'week' ? '按週檢視' : m === 'month' ? '按月檢視' : '按年檢視';

interface RecordsViewModeDropdownProps {
    visible: boolean;
    viewMode: RecordsViewMode;
    onClose: () => void;
    onSelect: (mode: RecordsViewMode) => void;
}

export default function RecordsViewModeDropdown({ visible, viewMode, onClose, onSelect }: RecordsViewModeDropdownProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    if (!visible) return null;

    return (
        <>
            <Pressable style={styles.dropdownBackdrop} onPress={onClose} />
            <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutUp.duration(150)} style={styles.dropdownMenu}>
                {VIEW_MODES.map(m => (
                    <Pressable
                        key={m}
                        style={[styles.dropdownItem, viewMode === m && styles.dropdownItemActive]}
                        onPress={() => onSelect(m)}
                    >
                        <View style={styles.dropdownItemContent}>
                            <Text style={[styles.dropdownItemText, viewMode === m && styles.dropdownItemTextActive]}>
                                {viewModeLabel(m)}
                            </Text>
                            {viewMode === m && <Ionicons name="checkmark" size={18} color={colors.textWhite} />}
                        </View>
                    </Pressable>
                ))}
            </Animated.View>
        </>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    dropdownBackdrop: {
        ...StyleSheet.absoluteFill,
        backgroundColor: colors.scrim,
        zIndex: 90,
    },
    dropdownMenu: {
        position: 'absolute',
        top: 10,
        alignSelf: 'center',
        backgroundColor: colors.surfaceContainer,
        width: 180,
        borderRadius: RADIUS.md,
        padding: 8,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
        zIndex: 100,
    },
    dropdownItem: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderRadius: RADIUS.sm,
        marginBottom: 2,
        minHeight: 44,
        justifyContent: 'center',
    },
    dropdownItemActive: { backgroundColor: colors.primaryContainer },
    dropdownItemContent: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    dropdownItemText: { fontSize: 14, fontWeight: '600', color: colors.onSurface },
    dropdownItemTextActive: { color: colors.onPrimaryContainer },
});