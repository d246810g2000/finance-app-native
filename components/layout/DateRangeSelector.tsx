import React, { useMemo, useCallback, useState } from 'react';
import { View, Text, Pressable, Modal, StyleSheet } from 'react-native';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import UnifiedDateNavigator from './UnifiedDateNavigator';
import ModalBackdrop from '../ui/ModalBackdrop';
import { endOfMonth, endOfYear, startOfMonth, startOfYear } from '../../utils/dateUtils';

interface DateRangeSelectorProps {
    startDate: Date;
    endDate: Date;
    onDateChange: (start: Date, end: Date) => void;
    subLabel?: string;
}

export default function DateRangeSelector({ startDate, endDate, onDateChange, subLabel }: DateRangeSelectorProps) {
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const [showModal, setShowModal] = useState(false);

    const durationInDays = useMemo(() => {
        const diffTime = new Date(endDate).setHours(0, 0, 0, 0) - new Date(startDate).setHours(0, 0, 0, 0);
        return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
    }, [startDate, endDate]);

    const handleShift = useCallback((direction: 'prev' | 'next') => {
        const shiftMs = durationInDays * (1000 * 60 * 60 * 24);
        const shift = direction === 'prev' ? -shiftMs : shiftMs;
        const newStart = new Date(startDate.getTime() + shift);
        const newEnd = new Date(endDate.getTime() + shift);
        newStart.setHours(0, 0, 0, 0);
        newEnd.setHours(23, 59, 59, 999);
        onDateChange(newStart, newEnd);
    }, [startDate, endDate, durationInDays, onDateChange]);

    const dateDisplay = `${startDate.toLocaleDateString('zh-TW')} - ${endDate.toLocaleDateString('zh-TW')}`;

    const setPresetRange = useCallback((days: number) => {
        const end = new Date();
        end.setHours(23, 59, 59, 999);
        const start = new Date();
        start.setDate(start.getDate() - (days - 1));
        start.setHours(0, 0, 0, 0);
        onDateChange(start, end);
        setShowModal(false);
    }, [onDateChange]);

    const setMonthRange = useCallback((offset: number) => {
        const target = new Date();
        target.setMonth(target.getMonth() + offset, 1);
        onDateChange(startOfMonth(target), endOfMonth(target));
        setShowModal(false);
    }, [onDateChange]);

    const setYearRange = useCallback(() => {
        const now = new Date();
        onDateChange(startOfYear(now), endOfYear(now));
        setShowModal(false);
    }, [onDateChange]);

    return (
        <>
            <UnifiedDateNavigator
                dateLabel={dateDisplay}
                subLabel={subLabel}
                onPrev={() => handleShift('prev')}
                onNext={() => handleShift('next')}
                onCenterPress={() => setShowModal(true)}
            />

            <Modal visible={showModal} animationType="fade" transparent>
                <ModalBackdrop colors={colors} style={styles.overlay}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowModal(false)} />
                    <View style={[styles.modalCard, { borderWidth: 1, borderColor: colors.outlineVariant }]}>
                        <Text style={styles.modalTitle}>選擇日期範圍</Text>

                        <Text style={styles.sectionLabel}>快捷選擇</Text>
                        <View style={styles.presetGrid}>
                            {[
                                { label: '7 天', days: 7 },
                                { label: '30 天', days: 30 },
                                { label: '90 天', days: 90 },
                                { label: '180 天', days: 180 },
                                { label: '365 天', days: 365 },
                            ].map(p => (
                                <Pressable
                                    key={p.days}
                                    style={({ pressed }) => [
                                        styles.presetBtn,
                                        pressed && styles.presetBtnPressed
                                    ]}
                                    onPress={() => setPresetRange(p.days)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`快捷選擇最近 ${p.label}`}
                                >
                                    <Text style={styles.presetBtnText}>{p.label}</Text>
                                </Pressable>
                            ))}
                        </View>

                        <Text style={styles.sectionLabel}>月份</Text>
                        <View style={styles.presetGrid}>
                            {[
                                { label: '本月', onPress: () => setMonthRange(0) },
                                { label: '今年', onPress: setYearRange },
                            ].map(m => (
                                <Pressable
                                    key={m.label}
                                    style={({ pressed }) => [
                                        styles.presetBtn,
                                        pressed && styles.presetBtnPressed
                                    ]}
                                    onPress={m.onPress}
                                    accessibilityRole="button"
                                    accessibilityLabel={`選擇${m.label}`}
                                >
                                    <Text style={styles.presetBtnText}>{m.label}</Text>
                                </Pressable>
                            ))}
                        </View>

                        <Pressable
                            style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.7 }]}
                            onPress={() => setShowModal(false)}
                            accessibilityRole="button"
                            accessibilityLabel="取消選擇日期範圍"
                        >
                            <Text style={styles.cancelBtnText}>取消</Text>
                        </Pressable>
                    </View>
                </ModalBackdrop>
            </Modal>
        </>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) => StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCard: {
        backgroundColor: colors.surfaceContainer,
        ...withContinuousRadius(RADIUS.xl),
        padding: 24,
        width: '85%',
        maxWidth: 400,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
    },
    modalTitle: {
        ...typography.h3,
        textAlign: 'center',
        marginBottom: 24,
        letterSpacing: -0.3,
    },
    sectionLabel: {
        ...typography.caption,
        marginBottom: 10,
        marginTop: 8,
    },
    presetGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 16,
    },
    presetBtn: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        ...withContinuousRadius(RADIUS.md),
        borderWidth: 1.5,
        borderColor: colors.divider,
    },
    presetBtnPressed: {
        backgroundColor: colors.primaryContainer,
        borderColor: colors.outlineVariant,
        transform: [{ scale: 0.96 }],
    },
    presetBtnText: {
        ...typography.body,
        fontWeight: '600',
        color: colors.textPrimary,
    },
    cancelBtn: {
        marginTop: 12,
        paddingVertical: 14,
        alignItems: 'center',
        ...withContinuousRadius(RADIUS.md),
        backgroundColor: colors.surface,
    },
    cancelBtnText: {
        ...typography.subtitle,
        color: colors.textSecondary,
    },
});
