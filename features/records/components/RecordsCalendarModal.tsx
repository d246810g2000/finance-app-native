import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import MonthlyCalendar from '../../../components/MonthlyCalendar';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { RawRecord, TransformedRecord } from '../../../types';

interface RecordsCalendarModalProps {
    visible: boolean;
    records: RawRecord[];
    currentDate: Date;
    onClose: () => void;
    onDateClick: (date: Date, records: TransformedRecord[]) => void;
}

export default function RecordsCalendarModal({
    visible,
    records,
    currentDate,
    onClose,
    onDateClick,
}: RecordsCalendarModalProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <ModalBackdrop colors={colors} style={styles.modalOverlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
                <View style={styles.calendarModalContent}>
                    <MonthlyCalendar
                        records={records}
                        accountFilter={null}
                        currentMonthStr={`${currentDate.getFullYear()}/${String(currentDate.getMonth() + 1).padStart(2, '0')}`}
                        onDateClick={onDateClick}
                        selectedDate={null}
                    />
                </View>
            </ModalBackdrop>
        </Modal>
    );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
    modalOverlay: { flex: 1, justifyContent: 'center' },
    calendarModalContent: {
        backgroundColor: colors.surfaceContainer,
        margin: 20,
        ...withContinuousRadius(RADIUS.md),
        padding: 12,
        paddingBottom: 20,
    },
});