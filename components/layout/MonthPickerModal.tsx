import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppColors, RADIUS } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import ModalBackdrop from '../ui/ModalBackdrop';

interface MonthPickerModalProps {
    visible: boolean;
    selected: Date;
    onClose: () => void;
    onSelect: (monthStart: Date) => void;
}

/** 與預算頁相同的年／月格狀選擇。 */
export default function MonthPickerModal({ visible, selected, onClose, onSelect }: MonthPickerModalProps) {
    const { colors, typography, isDark } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const [year, setYear] = useState(() => selected.getFullYear());

    useEffect(() => {
        if (visible) setYear(selected.getFullYear());
    }, [visible, selected]);

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <ModalBackdrop colors={colors} placement="center" isDark={isDark}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
                <View style={styles.monthPickerContent}>
                    <View style={styles.monthPickerHeader}>
                        <Pressable onPress={() => setYear(value => value - 1)} hitSlop={8} accessibilityLabel="上一年">
                            <Ionicons name="chevron-back" size={24} color={colors.primary} />
                        </Pressable>
                        <Text style={styles.monthPickerTitle}>{year} 年</Text>
                        <Pressable onPress={() => setYear(value => value + 1)} hitSlop={8} accessibilityLabel="下一年">
                            <Ionicons name="chevron-forward" size={24} color={colors.primary} />
                        </Pressable>
                    </View>
                    <View style={styles.monthGrid}>
                        {Array.from({ length: 12 }, (_, monthIndex) => {
                            const active = selected.getFullYear() === year && selected.getMonth() === monthIndex;
                            return (
                                <Pressable
                                    key={monthIndex}
                                    style={[styles.monthCell, active && styles.monthCellActive]}
                                    onPress={() => onSelect(new Date(year, monthIndex, 1))}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${year}年${monthIndex + 1}月`}
                                >
                                    <Text style={[styles.monthCellText, active && styles.monthCellTextActive]}>
                                        {monthIndex + 1}月
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                </View>
            </ModalBackdrop>
        </Modal>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) => StyleSheet.create({
    monthPickerContent: {
        backgroundColor: colors.surfaceContainer,
        borderRadius: RADIUS.md,
        padding: 20,
        width: '100%',
        maxWidth: 340,
        alignSelf: 'center',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.outlineVariant,
    },
    monthPickerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 16,
    },
    monthPickerTitle: { ...typography.h3 },
    monthGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
    monthCell: {
        width: '30%',
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: RADIUS.sm,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.divider,
    },
    monthCellActive: { backgroundColor: colors.primaryContainer, borderColor: colors.primaryContainer },
    monthCellText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
    monthCellTextActive: { color: colors.textWhite, fontWeight: '700' },
});
