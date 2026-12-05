import React, { useState, useEffect, useMemo } from 'react';
import { formatNumber } from '../../utils/format';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { RawRecord, BudgetGlobalConfig, BudgetRule } from '../../types';
import { AppColors } from '../../theme';
import { useAppTheme } from '../../context/ThemeContext';
import ModalBackdrop from '../ui/ModalBackdrop';
import BatchBudgetModal from '../budget/BatchBudgetModal';
import { ProjectLifecycle } from '../../services/financeService';
import { isTravelProjectName, sanitizeSplitProjects } from '../../services/projectDefinitions';

/** 自動預設時間軸：排除日常專案，避免一進來被佔滿 */
const AUTO_EXCLUDE_NAMES = new Set(['正常開銷', '共同開銷']);

export function getAutoTimelineProjectNames(lifecycles: ProjectLifecycle[]): string[] {
    return lifecycles
        .filter((l) => l.monthSpan >= 2 && l.totalExpense >= 50000 && !AUTO_EXCLUDE_NAMES.has(l.name))
        .slice(0, 6)
        .map((l) => l.name);
}

/** 設定可勾選清單：所有有支出的專案（含正常／共同開銷） */
export function getTimelineCandidateProjects(lifecycles: ProjectLifecycle[]): ProjectLifecycle[] {
    return [...lifecycles].sort((a, b) => b.totalExpense - a.totalExpense);
}

interface ProjectSettingsModalProps {
    visible: boolean;
    onClose: () => void;
    config: BudgetGlobalConfig;
    onSaveConfig: (config: BudgetGlobalConfig) => void;
    allRawRecords: RawRecord[];
    lifecycles: ProjectLifecycle[];
    globalExcludeTravel: boolean;
    onExcludeTravelChange: (value: boolean) => void;
    budgets: BudgetRule[];
    onSaveBudgets: (budgets: BudgetRule[]) => void;
    uniqueCategories: string[];
}

const getGroupMeta = (colors: AppColors) => ({
    fixed: { label: '固定支出', color: colors.yellow, bg: colors.yellowLight },
    daily: { label: '日常預算', color: colors.green, bg: colors.greenLight },
});

export default function ProjectSettingsModal({
    visible,
    onClose,
    config,
    onSaveConfig,
    allRawRecords,
    lifecycles,
    globalExcludeTravel,
    onExcludeTravelChange,
    budgets,
    onSaveBudgets,
    uniqueCategories,
}: ProjectSettingsModalProps) {
    const { colors, typography, isDark } = useAppTheme();
    const insets = useSafeAreaInsets();
    const groupMeta = useMemo(() => getGroupMeta(colors), [colors]);
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);

    const [timelineProjects, setTimelineProjects] = useState<Set<string>>(new Set());
    const [includedProjects, setIncludedProjects] = useState<Set<string>>(new Set());
    const [splitProjects, setSplitProjects] = useState<Set<string>>(new Set());
    const [projectGroups, setProjectGroups] = useState<{ [p: string]: 'fixed' | 'daily' }>({});
    const [excludeTravel, setExcludeTravel] = useState(globalExcludeTravel);
    const [isBatchEditVisible, setIsBatchEditVisible] = useState(false);

    const timelineCandidates = useMemo(() => getTimelineCandidateProjects(lifecycles), [lifecycles]);

    const uniqueProjects = useMemo(() => {
        const projects = new Set<string>();
        projects.add('正常開銷');
        projects.add('共同開銷');
        allRawRecords.forEach((r) => {
            const proj = r['專案'];
            if (proj && !proj.match(/^\d{6}-/)) projects.add(proj);
        });
        projects.add('');
        return Array.from(projects).filter((p) => p !== undefined).sort();
    }, [allRawRecords]);

    /** 分帳清單要含旅遊專案，讓使用者看得到「它是全額」；但不含空專案。 */
    const splitCandidates = useMemo(() => {
        const projects = new Set<string>(['正常開銷', '共同開銷']);
        allRawRecords.forEach((r) => {
            const proj = String(r['專案'] || '').trim();
            if (proj) projects.add(proj);
        });
        return Array.from(projects).sort();
    }, [allRawRecords]);

    const travelProjects = useMemo(
        () => splitCandidates.filter((name) => isTravelProjectName(name)),
        [splitCandidates],
    );

    const splitProjectNames = useMemo(
        () => Array.from(splitProjects).filter(Boolean).sort(),
        [splitProjects],
    );

    useEffect(() => {
        if (!visible) return;
        const auto = getAutoTimelineProjectNames(lifecycles);
        const saved = config.timelineProjects;
        setTimelineProjects(new Set(saved != null ? saved : auto));
        setIncludedProjects(new Set(config.includedProjects));
        setSplitProjects(new Set(sanitizeSplitProjects(config.splitProjects)));
        setProjectGroups(config.projectGroups || {});
        setExcludeTravel(globalExcludeTravel);
    }, [visible, config, lifecycles, globalExcludeTravel]);

    const toggleTimeline = (name: string) => {
        setTimelineProjects((prev) => {
            const next = new Set(prev);
            if (next.has(name)) next.delete(name);
            else next.add(name);
            return next;
        });
    };

    const toggleIncluded = (proj: string) => {
        setIncludedProjects((prev) => {
            const next = new Set(prev);
            if (next.has(proj)) next.delete(proj);
            else next.add(proj);
            return next;
        });
    };

    const toggleSplit = (proj: string) => {
        if (isTravelProjectName(proj)) return;
        setSplitProjects((prev) => {
            const next = new Set(prev);
            if (next.has(proj)) next.delete(proj);
            else next.add(proj);
            return next;
        });
    };

    const toggleProjectGroup = (proj: string) => {
        setProjectGroups((prev) => ({
            ...prev,
            [proj]: prev[proj] === 'fixed' ? 'daily' : 'fixed',
        }));
    };

    const handleSave = () => {
        onExcludeTravelChange(excludeTravel);
        onSaveConfig({
            ...config,
            includedProjects: Array.from(includedProjects),
            splitProjects: sanitizeSplitProjects(Array.from(splitProjects)),
            projectGroups,
            timelineProjects: Array.from(timelineProjects),
        });
        onClose();
    };

    const includedArray = Array.from(includedProjects).sort();

    return (
        <>
            <Modal visible={visible} animationType="slide" transparent presentationStyle="overFullScreen" onRequestClose={onClose}>
                <ModalBackdrop colors={colors} isDark={isDark}>
                    <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

                    <Animated.View entering={FadeInDown.springify()} style={styles.modalContent}>
                        <View style={styles.dragHandle} />

                        <View style={styles.header}>
                            <View style={styles.headerText}>
                                <Text style={styles.title}>專案與預算設定</Text>
                                <Text style={styles.subtitle}>時間軸顯示、預算納入專案與分帳規則</Text>
                            </View>
                            <Pressable onPress={handleSave} style={styles.saveBtn} accessibilityRole="button" accessibilityLabel="儲存">
                                <Text style={styles.saveBtnText}>儲存</Text>
                            </Pressable>
                        </View>

                        <ScrollView
                            style={styles.scrollView}
                            contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
                            showsVerticalScrollIndicator={false}
                        >
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>長期時間軸顯示</Text>
                                <Text style={styles.sectionDesc}>
                                    勾選要出現在專案頁上方時間軸的專案（含日常／長期專案）。
                                </Text>
                                {timelineCandidates.length === 0 ? (
                                    <Text style={styles.emptyHint}>尚無跨月專案可顯示</Text>
                                ) : (
                                    <View style={styles.card}>
                                        {timelineCandidates.map((l, index) => {
                                            const isLast = index === timelineCandidates.length - 1;
                                            return (
                                                <View
                                                    key={l.name}
                                                    style={[styles.row, !isLast && styles.rowBorder]}
                                                >
                                                    <View style={styles.rowTextCol}>
                                                        <Text style={styles.rowLabel}>{l.name}</Text>
                                                        <Text style={styles.rowMeta}>
                                                            {l.monthSpan} 個月 · ${formatNumber(l.totalExpense)}
                                                        </Text>
                                                    </View>
                                                    <Switch
                                                        value={timelineProjects.has(l.name)}
                                                        onValueChange={() => toggleTimeline(l.name)}
                                                        trackColor={{ false: colors.border, true: colors.primary }}
                                                        thumbColor={colors.textWhite}
                                                        ios_backgroundColor={colors.border}
                                                        accessibilityLabel={`時間軸顯示專案 ${l.name}`}
                                                    />
                                                </View>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>

                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>旅遊專案</Text>
                                <Text style={styles.sectionDesc}>
                                    旅遊專案（YYMMDD-）固定全額，不會折半；不同行程請用不同專案分開記錄。
                                    {travelProjects.length > 0 ? `目前有 ${travelProjects.length} 個旅遊專案。` : ''}
                                </Text>
                                <View style={styles.card}>
                                    <View style={styles.row}>
                                        <View style={styles.rowTextCol}>
                                            <Text style={styles.rowLabel}>排除旅遊專案</Text>
                                            <Text style={styles.rowMeta}>統計與列表自動剔除旅遊專案支出</Text>
                                        </View>
                                        <Switch
                                            value={excludeTravel}
                                            onValueChange={setExcludeTravel}
                                            trackColor={{ false: colors.border, true: colors.primary }}
                                            thumbColor={colors.textWhite}
                                            ios_backgroundColor={colors.border}
                                            accessibilityLabel="排除旅遊專案"
                                        />
                                    </View>
                                </View>
                            </View>

                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>納入預算計算的專案</Text>
                                <Text style={styles.sectionDesc}>只有勾選的專案才會被納入預算與支出統計。</Text>
                                <View style={styles.card}>
                                    {uniqueProjects.map((proj, index) => {
                                        const isLast = index === uniqueProjects.length - 1;
                                        return (
                                            <View key={`inc-${proj || 'empty'}`} style={[styles.row, !isLast && styles.rowBorder]}>
                                                <Text style={styles.rowLabel}>{proj || '(無專案)'}</Text>
                                                <Switch
                                                    value={includedProjects.has(proj)}
                                                    onValueChange={() => toggleIncluded(proj)}
                                                    trackColor={{ false: colors.border, true: colors.primary }}
                                                    thumbColor={colors.textWhite}
                                                    ios_backgroundColor={colors.border}
                                                    accessibilityLabel={`納入預算計算 ${proj || '無專案'}`}
                                                />
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>

                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>專案群組分類</Text>
                                <Text style={styles.sectionDesc}>
                                    固定支出會從總預算中扣除，以計算可支配的日常預算。點擊標籤切換。
                                </Text>
                                <View style={styles.card}>
                                    {includedArray.length === 0 ? (
                                        <Text style={[styles.emptyHint, { padding: 16 }]}>請先勾選要納入計算的專案</Text>
                                    ) : (
                                        includedArray.map((proj, index) => {
                                            const group = projectGroups[proj] || 'daily';
                                            const meta = groupMeta[group];
                                            const isLast = index === includedArray.length - 1;
                                            return (
                                                <View key={`grp-${proj || 'empty'}`} style={[styles.row, !isLast && styles.rowBorder]}>
                                                    <Text style={styles.rowLabel}>{proj || '(無專案)'}</Text>
                                                    <Pressable
                                                        onPress={() => toggleProjectGroup(proj)}
                                                        style={[styles.groupBadge, { backgroundColor: meta.bg }]}
                                                    >
                                                        <Text style={[styles.groupBadgeText, { color: meta.color }]}>
                                                            {meta.label}
                                                        </Text>
                                                    </Pressable>
                                                </View>
                                            );
                                        })
                                    )}
                                </View>
                            </View>

                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>分帳規則</Text>
                                <Text style={styles.sectionDesc}>
                                    勾選的專案以 50% 計入個人份額，與是否納入月預算分開。旅遊固定全額；婚禮寶典目前全額，等個人／共同比例確定後再勾選。
                                </Text>
                                <View style={styles.splitSummary}>
                                    <Text style={styles.splitSummaryTitle}>
                                        目前折半 {splitProjectNames.length} 個專案
                                    </Text>
                                    <Text style={styles.splitSummaryMeta}>
                                        {splitProjectNames.length > 0
                                            ? splitProjectNames.join('、')
                                            : '尚未勾選，所有專案都全額計入'}
                                    </Text>
                                </View>
                                <View style={styles.card}>
                                    {splitCandidates.map((proj, index) => {
                                        const isLast = index === splitCandidates.length - 1;
                                        const isTravel = isTravelProjectName(proj);
                                        const isSplit = splitProjects.has(proj);
                                        return (
                                            <View key={`split-${proj}`} style={[styles.row, !isLast && styles.rowBorder]}>
                                                <View style={styles.rowTextCol}>
                                                    <View style={styles.rowLabelRow}>
                                                        <Text style={styles.rowLabel}>{proj}</Text>
                                                        {isTravel ? (
                                                            <View style={styles.travelBadge}>
                                                                <Text style={styles.travelBadgeText}>旅遊</Text>
                                                            </View>
                                                        ) : null}
                                                    </View>
                                                    <Text style={styles.rowMeta}>
                                                        {isTravel
                                                            ? '固定全額，不列入分帳'
                                                            : isSplit ? '以 50% 計入個人份額' : '全額計入'}
                                                    </Text>
                                                </View>
                                                <Text style={[styles.splitStatus, { color: isSplit ? colors.blue : colors.textMuted }]}>
                                                    {isSplit ? '50%' : '全額'}
                                                </Text>
                                                <Switch
                                                    value={isSplit}
                                                    onValueChange={() => toggleSplit(proj)}
                                                    disabled={isTravel}
                                                    trackColor={{ false: colors.border, true: colors.blue }}
                                                    thumbColor={colors.textWhite}
                                                    ios_backgroundColor={colors.border}
                                                    accessibilityLabel={`${proj} ${isTravel ? '旅遊固定全額' : isSplit ? '目前折半 50%' : '目前全額'}`}
                                                />
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>

                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>類別預算</Text>
                                <View style={styles.card}>
                                    <Pressable
                                        onPress={() => setIsBatchEditVisible(true)}
                                        style={({ pressed }) => [styles.batchRow, pressed && { opacity: 0.7 }]}
                                        accessibilityRole="button"
                                    >
                                        <View style={[styles.batchIcon, { backgroundColor: colors.primaryContainer }]}>
                                            <Ionicons name="grid-outline" size={20} color={colors.blue} />
                                        </View>
                                        <View style={styles.rowTextCol}>
                                            <Text style={styles.rowLabel}>批次編輯預算額</Text>
                                            <Text style={styles.rowMeta}>一次設定各消費類別的月預算上限</Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                                    </Pressable>
                                </View>
                            </View>
                        </ScrollView>
                    </Animated.View>
                </ModalBackdrop>
            </Modal>

            <BatchBudgetModal
                visible={isBatchEditVisible}
                onClose={() => setIsBatchEditVisible(false)}
                currentBudgets={budgets}
                onSave={onSaveBudgets}
                uniqueCategories={uniqueCategories}
                allRawRecords={allRawRecords}
                config={{
                    ...config,
                    includedProjects: Array.from(includedProjects),
                    splitProjects: sanitizeSplitProjects(Array.from(splitProjects)),
                    projectGroups,
                    timelineProjects: Array.from(timelineProjects),
                }}
            />
        </>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) =>
    StyleSheet.create({
        modalContent: {
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            height: '90%',
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            borderBottomWidth: 0,
        },
        dragHandle: {
            width: 40,
            height: 5,
            backgroundColor: colors.border,
            borderRadius: 3,
            alignSelf: 'center',
            marginTop: 12,
            marginBottom: 8,
        },
        header: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingHorizontal: 20,
            paddingVertical: 16,
            borderBottomWidth: 1,
            borderBottomColor: colors.divider,
            gap: 12,
        },
        headerText: { flex: 1 },
        title: {
            ...typography.h3,
            letterSpacing: -0.3,
            marginBottom: 4,
        },
        subtitle: {
            ...typography.caption,
            color: colors.textSecondary,
        },
        saveBtn: {
            paddingHorizontal: 16,
            paddingVertical: 8,
            backgroundColor: colors.primaryContainer,
            borderRadius: 16,
        },
        saveBtnText: {
            color: colors.primary,
            fontWeight: '700',
            fontSize: 14,
        },
        scrollView: { flex: 1 },
        scrollContent: { padding: 16 },
        section: { marginBottom: 28 },
        sectionTitle: {
            fontSize: 16,
            fontWeight: '800',
            color: colors.textPrimary,
            marginBottom: 6,
            marginLeft: 4,
        },
        sectionDesc: {
            fontSize: 13,
            color: colors.textSecondary,
            marginBottom: 12,
            marginLeft: 4,
            lineHeight: 18,
        },
        card: {
            backgroundColor: colors.surfaceContainer,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.divider,
            overflow: 'hidden',
        },
        row: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingVertical: 12,
            paddingHorizontal: 16,
            gap: 12,
        },
        rowBorder: {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.divider,
        },
        rowTextCol: { flex: 1 },
        rowLabel: {
            fontSize: 16,
            fontWeight: '500',
            color: colors.textPrimary,
        },
        rowMeta: {
            fontSize: 12,
            color: colors.textMuted,
            marginTop: 2,
        },
        groupBadge: {
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 8,
        },
        groupBadgeText: { fontSize: 13, fontWeight: '700' },
        splitSummary: {
            backgroundColor: colors.surfaceContainer,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.divider,
            paddingVertical: 10,
            paddingHorizontal: 14,
            marginBottom: 10,
        },
        splitSummaryTitle: {
            fontSize: 14,
            fontWeight: '700',
            color: colors.textPrimary,
        },
        splitSummaryMeta: {
            fontSize: 12,
            color: colors.textMuted,
            marginTop: 2,
            lineHeight: 17,
        },
        rowLabelRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
        },
        splitStatus: {
            fontSize: 13,
            fontWeight: '700',
            minWidth: 34,
            textAlign: 'right',
        },
        travelBadge: {
            backgroundColor: colors.blueLight,
            paddingHorizontal: 6,
            paddingVertical: 1,
            borderRadius: 6,
        },
        travelBadgeText: {
            fontSize: 11,
            fontWeight: '700',
            color: colors.blue,
        },
        emptyHint: {
            fontSize: 13,
            color: colors.textMuted,
            fontStyle: 'italic',
            paddingVertical: 8,
            marginLeft: 4,
        },
        batchRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 14,
            paddingHorizontal: 16,
            gap: 12,
        },
        batchIcon: {
            width: 40,
            height: 40,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
        },
    });
