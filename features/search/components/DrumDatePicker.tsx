import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';

/**
 * 日期滾輪選擇器。
 *
 * 注意：`Wheel` 必須定義在 module scope。若在 render 內宣告，
 * 每次父層 state 變更都會產生新的 component type，React 會把三個
 * ScrollView 全部 unmount / remount，造成滾動位置跳動與多餘 mount。
 */

const ITEM_HEIGHT = 44;
const VISIBLE_ROWS = 3;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS;
const FIRST_YEAR_OFFSET = 5;
const YEAR_COUNT = 11;

interface WheelProps {
    data: readonly number[];
    selectedValue: number;
    onValueChange: (value: number) => void;
    styles: ReturnType<typeof createStyles>;
    colors: AppColors;
}

const Wheel = memo(function Wheel({ data, selectedValue, onValueChange, styles, colors }: WheelProps) {
    const scrollRef = useRef<ScrollView>(null);
    const lastAlignedIndex = useRef<number | null>(null);
    const selectedIndex = data.indexOf(selectedValue);

    // contentSize 量測完成後才對齊，避免在內容高度為 0 時 scrollTo 失效，
    // 也不用 setTimeout 猜時間。已對齊過的索引不重複處理，避免與使用者滾動互搶。
    const positionWheel = useCallback(() => {
        if (selectedIndex < 0) return;
        if (lastAlignedIndex.current === selectedIndex) return;
        lastAlignedIndex.current = selectedIndex;
        scrollRef.current?.scrollTo({ y: selectedIndex * ITEM_HEIGHT, animated: false });
    }, [selectedIndex]);

    const handleMomentumEnd = useCallback(
        (event: { nativeEvent: { contentOffset: { y: number } } }) => {
            const index = Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT);
            const nextValue = data[index];
            if (nextValue !== undefined) onValueChange(nextValue);
        },
        [data, onValueChange],
    );

    return (
        <View style={styles.wheel}>
            <View style={[styles.wheelSelectionLine, { top: ITEM_HEIGHT, backgroundColor: colors.divider }]} />
            <View style={[styles.wheelSelectionLine, { top: ITEM_HEIGHT * 2, backgroundColor: colors.divider }]} />
            <ScrollView
                ref={scrollRef}
                showsVerticalScrollIndicator={false}
                snapToInterval={ITEM_HEIGHT}
                decelerationRate="fast"
                onContentSizeChange={positionWheel}
                onMomentumScrollEnd={handleMomentumEnd}
                contentContainerStyle={styles.wheelContent}
            >
                {data.map((item) => (
                    <View key={item} style={styles.wheelCell}>
                        <Text
                            style={[
                                styles.wheelText,
                                selectedValue === item && styles.wheelTextActive,
                                { color: selectedValue === item ? colors.textPrimary : colors.textMuted },
                            ]}
                        >
                            {item}
                        </Text>
                    </View>
                ))}
            </ScrollView>
        </View>
    );
});

export interface DrumDatePickerProps {
    initialDate: Date;
    onConfirm: (date: Date) => void;
    onCancel: () => void;
}

export const DrumDatePicker = memo(function DrumDatePicker({
    initialDate,
    onConfirm,
    onCancel,
}: DrumDatePickerProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const years = useMemo(() => {
        const currentYear = new Date().getFullYear();
        return Array.from(
            { length: YEAR_COUNT },
            (_, i) => currentYear - FIRST_YEAR_OFFSET + i,
        );
    }, []);
    const months = useMemo(() => Array.from({ length: 12 }, (_, i) => i + 1), []);

    const [selectedYear, setSelectedYear] = useState(initialDate.getFullYear());
    const [selectedMonth, setSelectedMonth] = useState(initialDate.getMonth() + 1);
    const [selectedDay, setSelectedDay] = useState(initialDate.getDate());

    const daysInMonth = useMemo(
        () => new Date(selectedYear, selectedMonth, 0).getDate(),
        [selectedYear, selectedMonth],
    );
    const days = useMemo(
        () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
        [daysInMonth],
    );

    // 切換到天數較少的月份時（例如 1/31 → 2 月），把日期夾回合法範圍，
    // 避免 confirm 時被 Date 自動進位到隔月。
    useEffect(() => {
        setSelectedDay((prev) => (prev > daysInMonth ? daysInMonth : prev));
    }, [daysInMonth]);

    const handleConfirm = useCallback(() => {
        const safeDay = Math.min(selectedDay, daysInMonth);
        onConfirm(new Date(selectedYear, selectedMonth - 1, safeDay));
    }, [daysInMonth, onConfirm, selectedDay, selectedMonth, selectedYear]);

    return (
        <View style={styles.container}>
            <View style={styles.pickerRow}>
                <Wheel
                    data={years}
                    selectedValue={selectedYear}
                    onValueChange={setSelectedYear}
                    styles={styles}
                    colors={colors}
                />
                <Wheel
                    data={months}
                    selectedValue={selectedMonth}
                    onValueChange={setSelectedMonth}
                    styles={styles}
                    colors={colors}
                />
                <Wheel
                    data={days}
                    selectedValue={selectedDay}
                    onValueChange={setSelectedDay}
                    styles={styles}
                    colors={colors}
                />
            </View>
            <View style={styles.footer}>
                <Pressable
                    onPress={onCancel}
                    style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
                    accessibilityRole="button"
                    accessibilityLabel="取消選擇日期"
                >
                    <Text style={styles.cancelText}>取消</Text>
                </Pressable>
                <Pressable
                    onPress={handleConfirm}
                    style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
                    accessibilityRole="button"
                    accessibilityLabel="確定選擇日期"
                >
                    <Text style={styles.confirmText}>確定</Text>
                </Pressable>
            </View>
        </View>
    );
});

export default DrumDatePicker;

const createStyles = (colors: AppColors) => StyleSheet.create({
    container: { backgroundColor: colors.surfaceContainer, padding: 16 },
    pickerRow: { flexDirection: 'row', alignItems: 'center', height: WHEEL_HEIGHT },
    wheel: { flex: 1, height: WHEEL_HEIGHT, overflow: 'hidden' },
    wheelSelectionLine: { position: 'absolute', left: 0, right: 0, height: 1 },
    wheelContent: { paddingVertical: ITEM_HEIGHT },
    wheelCell: { height: ITEM_HEIGHT, justifyContent: 'center', alignItems: 'center' },
    wheelText: { fontSize: 18, fontWeight: '400' },
    wheelTextActive: { fontSize: 22, fontWeight: '700' },
    footer: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20, gap: 20 },
    button: { padding: 8, minHeight: 40, justifyContent: 'center' },
    buttonPressed: { opacity: 0.7 },
    cancelText: { color: colors.textMuted, fontSize: 16 },
    confirmText: { color: colors.green, fontSize: 16, fontWeight: '700' },
});
