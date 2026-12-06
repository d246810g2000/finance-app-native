import React, { useMemo } from 'react';
import { formatInteger } from '../../../utils/format';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS } from '../../../theme';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import BottomSheet from '../../../components/ui/BottomSheet';
import SheetHeader from '../../../components/ui/SheetHeader';
import type { UntaggedGroup } from '../../../services/health/dataQualityService';

interface UntaggedReviewSheetProps {
    visible: boolean;
    groups: UntaggedGroup[];
    totalCount: number;
    totalAmountTwd: number;
    share: number;
    onClose: () => void;
    onOpenGroup: (group: UntaggedGroup) => void;
    onViewAll: () => void;
}

/**
 * 未標專案的唯讀檢視。
 *
 * 這個 App 不負責改帳：資料一律先在 AndroMoney 記好、補上專案，再匯出 CSV。
 * 這裡只把「哪一類最該補」排出來，點進去看逐筆，方便回去改來源。
 */
export default function UntaggedReviewSheet({
    visible,
    groups,
    totalCount,
    totalAmountTwd,
    share,
    onClose,
    onOpenGroup,
    onViewAll,
}: UntaggedReviewSheetProps) {
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const insets = useSafeAreaInsets();

    return (
        <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
            <ModalBackdrop colors={colors}>
                <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel="關閉未標專案" />
                <BottomSheet maxHeight="88%" style={styles.sheet} contentStyle={styles.sheetContent}>
                    <SheetHeader
                        title="未標專案"
                        subtitle="在 AndroMoney 補上專案後重新匯出 CSV；這裡只做檢視"
                        onClose={onClose}
                    />

                    <ScrollView
                        style={styles.scroll}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={styles.summary}>
                            <Text style={styles.summaryValue}>{totalCount} 筆</Text>
                            <Text style={styles.summaryMeta}>
                                ${formatInteger(totalAmountTwd)} · 佔支出 {(share * 100).toFixed(0)}%
                            </Text>
                        </View>

                        <Text style={styles.sectionLabel}>依子分類排序（金額大 → 小）</Text>
                        {groups.map((group) => (
                            <Pressable
                                key={group.label}
                                onPress={() => onOpenGroup(group)}
                                style={({ pressed }) => [styles.groupRow, pressed && styles.pressed]}
                                accessibilityRole="button"
                                accessibilityLabel={`${group.label} ${group.count} 筆 ${Math.round(group.amountTwd)} 元，查看明細`}
                            >
                                <View style={styles.groupText}>
                                    <Text style={styles.groupLabel} numberOfLines={1}>{group.label}</Text>
                                    <Text style={styles.groupMeta}>
                                        {group.count} 筆 · ${formatInteger(group.amountTwd)}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                            </Pressable>
                        ))}
                        {groups.length === 0 ? (
                            <Text style={styles.empty}>支出都已標專案。</Text>
                        ) : null}
                    </ScrollView>

                    <View style={[styles.footer, { paddingBottom: insets.bottom + 12 }]}>
                        <Pressable
                            onPress={onViewAll}
                            style={({ pressed }) => [styles.allButton, pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel="查看未標專案全部明細"
                        >
                            <Text style={styles.allButtonText}>查看全部明細</Text>
                        </Pressable>
                    </View>
                </BottomSheet>
            </ModalBackdrop>
        </Modal>
    );
}

const createStyles = (
    colors: AppColors,
    typography: ReturnType<typeof useAppTheme>['typography'],
) => StyleSheet.create({
    dismissArea: { flex: 1, width: '100%' },
    sheet: { backgroundColor: colors.surface },
    sheetContent: { flexShrink: 1 },
    scroll: { flexGrow: 0 },
    scrollContent: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 8,
    },
    summary: {
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: RADIUS.md,
        backgroundColor: colors.surfaceContainer,
        marginBottom: 16,
    },
    summaryValue: { ...typography.body, fontWeight: '700', color: colors.textPrimary },
    summaryMeta: { ...typography.bodySm, color: colors.textMuted, marginTop: 2 },
    sectionLabel: {
        ...typography.labelLarge,
        color: colors.textMuted,
        marginBottom: 8,
    },
    groupRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: RADIUS.md,
        borderWidth: 1,
        borderColor: colors.divider,
        backgroundColor: colors.surfaceContainer,
        marginBottom: 6,
    },
    groupText: { flex: 1 },
    groupLabel: { ...typography.body, fontWeight: '600', color: colors.textPrimary },
    groupMeta: { ...typography.bodySm, color: colors.textMuted, marginTop: 1 },
    empty: { ...typography.bodySm, color: colors.textMuted, paddingVertical: 12 },
    footer: {
        paddingHorizontal: 20,
        paddingTop: 12,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.divider,
        backgroundColor: colors.surface,
    },
    allButton: {
        minHeight: 48,
        borderRadius: RADIUS.full,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 16,
    },
    allButtonText: { ...typography.body, fontWeight: '700', color: colors.primary },
    pressed: { opacity: 0.85 },
});
