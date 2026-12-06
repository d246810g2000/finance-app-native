import React, { useState, useCallback, useMemo } from 'react';
import { formatInteger } from '../../../utils/format';
import { View, Text, Pressable, ActivityIndicator, StyleSheet, ScrollView, Platform, Alert } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useFinanceRecords, useFinanceSettings } from '../../../context/FinanceContext';
import {
    readFileContent,
    parseCsvData,
    analyzeImport,
    validateSnapshotRecords,
    previewSnapshotDiff,
    CsvParseError,
    SnapshotSyncError,
    type ImportReport,
    type UpsertResult,
    type SnapshotDiffPreview,
} from '../../../services/records/csvImportService';
import { shareAndroMoneyCsv } from '../../../services/records/androMoneyCsvExport';
import { RawRecord, CustomAccountMappings } from '../../../types';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { AppColors, SHADOWS, RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { hapticSuccess, hapticLight } from '../../../utils/haptics';
import { Ionicons } from '@expo/vector-icons';
import { AccountMappingModal } from '../../account';
import { buildSnapshotConfirmCopy, formatSnapshotDiffSummary } from '../uploadViewModel';

interface UploadSectionProps {
    onUploadSuccess?: () => void;
}

export default function UploadSection({ onUploadSuccess }: UploadSectionProps) {
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const { syncSnapshot, records } = useFinanceRecords();
    const { customMappings, saveCustomMappings } = useFinanceSettings();
    const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
    const [selectedFileUri, setSelectedFileUri] = useState<string | null>(null);
    const [selectedFileObj, setSelectedFileObj] = useState<any>(null);
    const [encoding, setEncoding] = useState<'utf-8' | 'big5'>('utf-8');
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [importReport, setImportReport] = useState<ImportReport | null>(null);
    const [mergeStats, setMergeStats] = useState<UpsertResult | null>(null);
    const [diffPreview, setDiffPreview] = useState<SnapshotDiffPreview | null>(null);
    const [unmappedList, setUnmappedList] = useState<string[]>([]);
    const [isMappingModalVisible, setIsMappingModalVisible] = useState(false);
    const hasExistingData = records.length > 0;
    const hasSelectedFile = !!selectedFileUri;
    const successVisible = importReport != null;

    const resetSelectionExtras = () => {
        setError(null);
        setImportReport(null);
        setMergeStats(null);
        setDiffPreview(null);
    };

    const handlePickFile = useCallback(async () => {
        resetSelectionExtras();
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: '*/*',
                copyToCacheDirectory: true,
            });
            if (!result.canceled) {
                const file = result.assets ? result.assets[0] : (result as any);
                if (file?.uri) {
                    setSelectedFileName(file.name || 'selected_file');
                    setSelectedFileUri(String(file.uri));
                    // Web 才保留 File；Android/iOS 只記 uri，避免 RN 全域 File 造成誤判
                    setSelectedFileObj(Platform.OS === 'web' ? (file.file || null) : null);
                }
            }
        } catch (e: any) {
            setError(`無法選擇文件: ${e.message || '未知錯誤'}`);
        }
    }, []);

    const applySync = useCallback((parsedRecords: RawRecord[]) => {
        const report = analyzeImport(parsedRecords, customMappings);
        const stats = syncSnapshot(parsedRecords);
        setImportReport(report);
        setMergeStats(stats);
        setDiffPreview({
            added: stats.added,
            updated: stats.updated,
            unchanged: stats.unchanged,
            removed: stats.removed,
            removedIds: [],
            removedRatio: records.length > 0 ? stats.removed / records.length : 0,
        });
        hapticSuccess();

        if (report.unmappedAccounts.length > 0) {
            setUnmappedList(report.unmappedAccounts);
            setIsMappingModalVisible(true);
        } else if (onUploadSuccess) {
            setTimeout(() => onUploadSuccess(), 1600);
        }
    }, [customMappings, syncSnapshot, records.length, onUploadSuccess]);

    const handleParse = useCallback(async () => {
        if (!selectedFileUri && !selectedFileObj) return;
        setLoading(true);
        setError(null);
        setImportReport(null);
        setMergeStats(null);
        setDiffPreview(null);
        try {
            // Native 一律走 uri；Web 才用 File object。避免 RN 全域 File 誤判。
            const targetFile =
                Platform.OS === 'web' && selectedFileObj
                    ? selectedFileObj
                    : (selectedFileUri || selectedFileObj);
            const csvText = await readFileContent(targetFile, encoding);
            // 解析／驗證失敗不得改動本機
            const parsedRecords: RawRecord[] = parseCsvData(csvText);
            validateSnapshotRecords(parsedRecords);

            const preview = previewSnapshotDiff(records, parsedRecords);
            setDiffPreview(preview);
            const copy = buildSnapshotConfirmCopy(preview, records.length);

            if (copy.isNoop) {
                const report = analyzeImport(parsedRecords, customMappings);
                setImportReport(report);
                setMergeStats({
                    records: [],
                    added: 0,
                    updated: 0,
                    unchanged: preview.unchanged,
                    kept: preview.unchanged,
                    removed: 0,
                });
                Alert.alert(copy.title, copy.message);
                return;
            }

            Alert.alert(copy.title, copy.message, [
                { text: '取消', style: 'cancel' },
                {
                    text: preview.removed > 0 ? '確認同步並刪除' : '確認同步',
                    style: preview.removed > 0 ? 'destructive' : 'default',
                    onPress: () => applySync(parsedRecords),
                },
            ]);
        } catch (e: any) {
            const detail = e?.message || String(e) || '未知錯誤';
            const prefix =
                e instanceof SnapshotSyncError || e instanceof CsvParseError
                    ? '同步中止：'
                    : '解析失敗：';
            setError(`${prefix}${detail}`);
            setDiffPreview(null);
        } finally {
            setLoading(false);
        }
    }, [
        selectedFileUri,
        selectedFileObj,
        encoding,
        records,
        customMappings,
        applySync,
    ]);

    const handleSaveMappings = async (newMappings: CustomAccountMappings) => {
        await saveCustomMappings(newMappings);
        setIsMappingModalVisible(false);
        if (onUploadSuccess) onUploadSuccess();
    };

    const handleExportAndroMoney = useCallback(async () => {
        if (records.length === 0) {
            setError('尚無資料可匯出，請先匯入 CSV');
            return;
        }
        setExporting(true);
        setError(null);
        try {
            await shareAndroMoneyCsv(records);
            hapticSuccess();
        } catch (e: unknown) {
            const message = e instanceof Error ? e.message : '未知錯誤';
            setError(`匯出失敗：${message}`);
        } finally {
            setExporting(false);
        }
    }, [records]);

    const formatYmd = (ymd: string | null) => {
        if (!ymd || ymd.length < 8) return '—';
        return `${ymd.slice(0, 4)}.${ymd.slice(4, 6)}.${ymd.slice(6, 8)}`;
    };

    return (
        <ScrollView style={styles.scroll} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            <Animated.View entering={FadeInDown.springify()}>
                <View style={styles.intro}>
                    <Text style={styles.eyebrow}>資料管理</Text>
                    <Text style={styles.pageTitle}>匯入與匯出</Text>
                    <Text style={styles.pageDescription}>
                        從 AndroMoney 匯入 CSV 建立總覽，或把本機資料匯出回官方格式。
                    </Text>
                </View>

                <View style={styles.ioSection}>
                    <Text style={styles.ioSectionTitle}>匯入</Text>
                    <Pressable
                        style={({ pressed }) => [styles.uploadArea, pressed ? { opacity: 0.85, transform: [{ scale: 0.98 }] } : {}]}
                        onPress={handlePickFile}
                        accessibilityRole="button"
                        accessibilityLabel="選擇 CSV 檔案"
                        testID="upload-pick-csv"
                    >
                        <View style={styles.uploadIconCircle}>
                            <Ionicons name="cloud-upload-outline" size={40} color={colors.primary} />
                        </View>
                        <Text style={styles.uploadTitle}>選擇 CSV 檔案</Text>
                        <Text style={styles.uploadSubtitle}>支援 AndroMoney 完整歷史 CSV（依 UID 快照同步）</Text>
                    </Pressable>
                </View>

                {selectedFileName ? (
                    <Animated.View entering={FadeInUp.springify()} style={styles.fileInfo}>
                        <View style={styles.fileIcon}>
                            <Ionicons name="document-text-outline" size={20} color={colors.primary} />
                        </View>
                        <View style={styles.fileTextWrap}>
                            <Text style={styles.fileStatus}>已選擇檔案</Text>
                            <Text style={styles.fileName} numberOfLines={1}>{selectedFileName}</Text>
                        </View>
                        <Pressable
                            onPress={() => {
                                setSelectedFileName(null);
                                setSelectedFileUri(null);
                                setSelectedFileObj(null);
                                resetSelectionExtras();
                            }}
                            hitSlop={10}
                            accessibilityRole="button"
                            accessibilityLabel="移除已選擇的檔案"
                        >
                            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                        </Pressable>
                    </Animated.View>
                ) : null}

                <View style={styles.encodingSection}>
                    <Text style={styles.encodingLabel}>編碼格式</Text>
                    <View style={styles.encodingToggle}>
                        {(['utf-8', 'big5'] as const).map(enc => (
                            <Pressable
                                key={enc}
                                style={[styles.encodingBtn, encoding === enc ? styles.encodingBtnActive : null]}
                                onPress={() => setEncoding(enc)}
                                accessibilityRole="button"
                                accessibilityLabel={`編碼 ${enc === 'utf-8' ? 'UTF-8' : 'Big-5'}`}
                                accessibilityState={{ selected: encoding === enc }}
                                testID={`upload-encoding-${enc}`}
                            >
                                <Text style={[styles.encodingBtnText, encoding === enc ? styles.encodingBtnTextActive : null]}>
                                    {enc === 'utf-8' ? 'UTF-8' : 'Big-5'}
                                </Text>
                            </Pressable>
                        ))}
                    </View>
                </View>

                {hasExistingData ? (
                    <View style={styles.encodingSection}>
                        <Text style={styles.encodingLabel}>同步方式</Text>
                        <Text style={styles.modeHint}>
                            以完整 AndroMoney CSV 為真相來源：依 UID 新增／更新／刪除，並保留本機對帳狀態。
                            有刪除時會先預覽並請你確認。目前本機 {formatInteger(records.length)} 筆。
                        </Text>
                    </View>
                ) : null}

                {diffPreview && !successVisible ? (
                    <View style={styles.previewCard}>
                        <Text style={styles.previewTitle}>同步預覽（尚未寫入）</Text>
                        <Text style={styles.previewLine}>{formatSnapshotDiffSummary(diffPreview)}</Text>
                    </View>
                ) : null}

                {!successVisible && (
                    <View style={styles.actionSection}>
                        <Pressable
                            style={({ pressed }) => [
                                styles.uploadBtn,
                                (!hasSelectedFile || loading) && styles.uploadBtnDisabled,
                                pressed && hasSelectedFile && !loading ? styles.uploadBtnPressed : null,
                            ]}
                            onPress={handleParse}
                            disabled={!hasSelectedFile || loading}
                            accessibilityRole="button"
                            accessibilityLabel="同步最新 AndroMoney CSV"
                            testID="upload-sync-csv"
                        >
                            {loading ? (
                                <ActivityIndicator color={colors.textWhite} size="small" />
                            ) : (
                                <View style={styles.uploadBtnContent}>
                                    <Ionicons
                                        name={hasExistingData ? 'sync-outline' : 'arrow-up-circle-outline'}
                                        size={20}
                                        color={hasSelectedFile ? colors.textWhite : colors.textMuted}
                                    />
                                    <Text style={[styles.uploadBtnText, !hasSelectedFile && styles.uploadBtnTextDisabled]}>
                                        同步最新 AndroMoney CSV
                                    </Text>
                                </View>
                            )}
                        </Pressable>
                        {!hasSelectedFile ? <Text style={styles.actionHint}>請先選擇 CSV 檔案以啟用同步</Text> : null}
                    </View>
                )}

                {error ? (
                    <Animated.View entering={FadeInUp.springify()} style={styles.errorCard}>
                        <Ionicons name="alert-circle-outline" size={20} color={colors.red} />
                        <Text style={styles.errorText}>{error}</Text>
                    </Animated.View>
                ) : null}

                {importReport ? (
                    <Animated.View entering={FadeInUp.springify()} style={styles.reportCard}>
                        <View style={styles.reportHeader}>
                            <Ionicons name="checkmark-circle-outline" size={22} color={colors.green} />
                            <Text style={styles.reportTitle}>同步完成</Text>
                        </View>
                        <Text style={styles.reportLine}>總列數 {formatInteger(importReport.totalRows)}　·　可分析 {formatInteger(importReport.importableRows)}</Text>
                        <Text style={styles.reportLine}>SYSTEM {importReport.systemSkipped} 筆不納入財務分析</Text>
                        <Text style={styles.reportLine}>
                            商家：欄位 {importReport.merchantFromField}　·　備註抽取 {importReport.merchantFromNotes}　·　後備 {importReport.merchantFallback}
                        </Text>
                        <Text style={styles.reportLine}>
                            日期 {formatYmd(importReport.dateMin)} – {formatYmd(importReport.dateMax)}　·　專案 {importReport.uniqueProjects} 種
                        </Text>
                        {importReport.unmappedAccounts.length > 0 ? (
                            <Text style={styles.reportWarn}>
                                未對應帳戶 {importReport.unmappedAccounts.length} 個：{importReport.unmappedAccounts.slice(0, 5).join('、')}
                                {importReport.unmappedAccounts.length > 5 ? '…' : ''}
                            </Text>
                        ) : (
                            <Text style={styles.reportOk}>帳戶皆已對應</Text>
                        )}
                        {importReport.unknownCurrencies.length > 0 ? (
                            <Text style={styles.reportWarn}>
                                無匯率幣別 {importReport.unknownCurrencies.length} 種（保留原幣、未當 0 元加總）：
                                {importReport.unknownCurrencies.slice(0, 5).join('、')}
                                {importReport.unknownCurrencies.length > 5 ? '…' : ''}
                            </Text>
                        ) : null}
                        {mergeStats ? (
                            <Text style={styles.reportLine}>
                                差分：新增 {mergeStats.added}　·　更新 {mergeStats.updated}
                                {'　·　未變 '}{mergeStats.unchanged ?? mergeStats.kept}
                                {'　·　刪除 '}{mergeStats.removed}
                            </Text>
                        ) : null}
                        {importReport.reviewHints.length > 0 ? (
                            <View style={styles.hintSection}>
                                <Text style={styles.hintTitle}>
                                    建議檢查（{importReport.reviewHintCounts.high + importReport.reviewHintCounts.medium} 項，不會自動修改）
                                </Text>
                                {importReport.reviewHints.slice(0, 5).map((hint) => (
                                    <Text key={`${hint.recordId}-${hint.kind}`} style={styles.hintLine}>
                                        · [{hint.severity}] {hint.date} {hint.category}/{hint.sub}
                                        {hint.project ? ` · ${hint.project}` : ''} — {hint.reason}
                                    </Text>
                                ))}
                                {importReport.reviewHints.length > 5 ? (
                                    <Text style={styles.hintMore}>另有 {importReport.reviewHints.length - 5} 項，執行 npm run audit:records 看完整報告</Text>
                                ) : null}
                            </View>
                        ) : (
                            <Text style={styles.reportOk}>記帳歸屬未發現需優先處理項目</Text>
                        )}
                    </Animated.View>
                ) : null}

                <View style={[styles.ioSection, styles.exportSection]}>
                    <Text style={styles.ioSectionTitle}>匯出</Text>
                    {hasExistingData ? (
                        <View style={styles.exportCard}>
                            <View style={styles.existingDataRow}>
                                <Ionicons name="stats-chart-outline" size={18} color={colors.primary} />
                                <Text style={styles.existingDataText}>
                                    本機 {formatInteger(records.length)} 筆紀錄
                                </Text>
                            </View>
                            <Pressable
                                style={({ pressed }) => [
                                    styles.exportBtn,
                                    exporting && styles.uploadBtnDisabled,
                                    pressed && !exporting ? styles.uploadBtnPressed : null,
                                ]}
                                onPress={handleExportAndroMoney}
                                disabled={exporting}
                                accessibilityRole="button"
                                accessibilityLabel="匯出 AndroMoney CSV"
                            >
                                {exporting ? (
                                    <ActivityIndicator color={colors.primary} />
                                ) : (
                                    <View style={styles.uploadBtnContent}>
                                        <Ionicons name="share-outline" size={20} color={colors.primary} />
                                        <Text style={styles.exportBtnText}>
                                            匯出 AndroMoney CSV
                                        </Text>
                                    </View>
                                )}
                            </Pressable>
                            <Text style={styles.modeHint}>
                                官方格式（含 Id、uid、Periodic），可匯入回 AndroMoney App。
                            </Text>
                        </View>
                    ) : (
                        <View style={styles.exportEmptyCard}>
                            <Ionicons name="share-outline" size={20} color={colors.textMuted} />
                            <Text style={styles.exportEmptyText}>
                                尚無本機資料。先匯入 CSV 後即可匯出。
                            </Text>
                        </View>
                    )}
                </View>
            </Animated.View>
            <AccountMappingModal
                visible={isMappingModalVisible}
                onClose={() => setIsMappingModalVisible(false)}
                unmappedAccounts={unmappedList}
                onSave={handleSaveMappings}
                existingMappings={customMappings}
            />
        </ScrollView>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) => StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.surface },
    container: { padding: 24, justifyContent: 'flex-start', paddingTop: 32, paddingBottom: 40 },
    intro: { marginBottom: 24 },
    eyebrow: { ...typography.caption, color: colors.primary, marginBottom: 8 },
    pageTitle: { ...typography.h1, fontSize: 26, marginBottom: 8 },
    pageDescription: { ...typography.body, color: colors.textMuted, lineHeight: 22 },
    ioSection: { marginBottom: 8 },
    exportSection: { marginTop: 32 },
    ioSectionTitle: {
        ...typography.caption,
        fontWeight: '800',
        color: colors.onSurfaceVariant,
        letterSpacing: 0.4,
        marginBottom: 10,
        marginLeft: 2,
    },
    uploadArea: { backgroundColor: colors.surfaceContainer, borderWidth: 2, borderColor: colors.outlineVariant, borderStyle: 'dashed', ...withContinuousRadius(RADIUS.xl), paddingVertical: 48, alignItems: 'center' },
    uploadIconCircle: { width: 68, height: 68, borderRadius: 34, backgroundColor: colors.primaryContainer, justifyContent: 'center', alignItems: 'center', marginBottom: 16, borderWidth: 1, borderColor: colors.outlineVariant },
    uploadTitle: { ...typography.h2, fontSize: 20, marginBottom: 6 },
    uploadSubtitle: { ...typography.body, color: colors.textMuted },
    fileInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 24, backgroundColor: colors.primaryContainer, padding: 14, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.outlineVariant, ...SHADOWS.sm },
    fileIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceContainer, borderRadius: RADIUS.sm },
    fileTextWrap: { flex: 1 },
    fileStatus: { ...typography.caption, color: colors.primary, marginBottom: 2 },
    fileName: { ...typography.body, fontWeight: '700', color: colors.textPrimary },
    encodingSection: { marginTop: 28 },
    exportCard: {
        padding: 16,
        backgroundColor: colors.primaryContainer,
        borderRadius: RADIUS.lg,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        ...SHADOWS.sm,
    },
    exportEmptyCard: {
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        backgroundColor: colors.surfaceContainer,
        borderRadius: RADIUS.lg,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
    },
    exportEmptyText: {
        ...typography.bodySm,
        color: colors.textMuted,
        flex: 1,
        lineHeight: 18,
    },
    existingDataRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 12,
    },
    exportBtn: {
        backgroundColor: colors.surfaceContainer,
        minHeight: 56,
        paddingHorizontal: 18,
        borderRadius: RADIUS.lg,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.outlineVariant,
    },
    exportBtnText: { ...typography.body, fontWeight: '700', color: colors.primary },
    encodingLabel: { ...typography.body, fontWeight: '700', marginBottom: 10 },
    encodingToggle: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: RADIUS.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.outlineVariant, ...SHADOWS.sm },
    encodingBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
    encodingBtnActive: { backgroundColor: colors.primary, borderRadius: RADIUS.sm, margin: 2, ...SHADOWS.sm },
    encodingBtnText: { ...typography.body, fontWeight: '600', color: colors.textMuted },
    encodingBtnTextActive: { color: colors.textWhite },
    modeHint: { ...typography.bodySm, color: colors.textMuted, marginTop: 10, lineHeight: 18 },
    previewCard: {
        marginTop: 16,
        padding: 14,
        borderRadius: RADIUS.md,
        backgroundColor: colors.surfaceContainer,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        gap: 4,
    },
    previewTitle: { ...typography.body, fontWeight: '700', color: colors.textPrimary },
    previewLine: { ...typography.bodySm, color: colors.textSecondary, lineHeight: 20 },
    actionSection: { marginTop: 28 },
    uploadBtn: { backgroundColor: colors.primary, minHeight: 56, paddingHorizontal: 18, borderRadius: RADIUS.lg, alignItems: 'center', justifyContent: 'center' },
    uploadBtnDisabled: { backgroundColor: colors.surfaceContainer, shadowOpacity: 0, borderWidth: 1, borderColor: colors.outlineVariant },
    uploadBtnPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
    uploadBtnContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    uploadBtnText: { color: colors.textWhite, fontSize: 16, fontWeight: '800', letterSpacing: 0.2 },
    uploadBtnTextDisabled: { color: colors.textMuted },
    actionHint: { ...typography.bodySm, color: colors.textMuted, textAlign: 'center', marginTop: 10 },
    errorCard: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, backgroundColor: colors.redLight, padding: 16, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.red, ...SHADOWS.sm },
    errorText: { ...typography.body, color: colors.red, fontWeight: '600', flex: 1 },
    reportCard: { marginTop: 20, backgroundColor: colors.greenLight, padding: 16, borderRadius: RADIUS.md, borderWidth: 1, borderColor: colors.green, ...SHADOWS.sm, gap: 6 },
    reportHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
    reportTitle: { ...typography.body, color: colors.green, fontWeight: '800', fontSize: 16 },
    reportLine: { ...typography.bodySm, color: colors.textPrimary, lineHeight: 20 },
    reportOk: { ...typography.bodySm, color: colors.green, fontWeight: '600' },
    reportWarn: { ...typography.bodySm, color: colors.yellow, fontWeight: '600', marginTop: 2 },
    hintSection: { marginTop: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, gap: 4 },
    hintTitle: { ...typography.bodySm, color: colors.textPrimary, fontWeight: '700' },
    hintLine: { ...typography.bodySm, color: colors.textSecondary, lineHeight: 18 },
    hintMore: { ...typography.bodySm, color: colors.textMuted, marginTop: 2 },
    existingDataText: { ...typography.body, color: colors.primary, fontWeight: '600', textAlign: 'left', flex: 1 },
});
