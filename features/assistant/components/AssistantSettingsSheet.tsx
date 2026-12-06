import React, { useEffect, useMemo, useState } from 'react';
import {
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import BottomSheet from '../../../components/ui/BottomSheet';
import SheetHeader from '../../../components/ui/SheetHeader';
import AppPressable from '../../../components/ui/AppPressable';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import {
    AI_MODEL_OPTIONS,
    DEFAULT_AI_MODEL,
    loadAiConfig,
    maskApiKey,
    readEnvApiKey,
    saveAiSettings,
    type AiConfig,
} from '../../../services/ai/aiConfig';

interface AssistantSettingsSheetProps {
    visible: boolean;
    config: AiConfig;
    onClose: () => void;
    onSaved: (config: AiConfig) => void;
}

function sourceLabel(config: AiConfig): string {
    if (config.source === 'saved') return '已儲存在本機';
    if (config.source === 'env') return '來自 .env.local';
    return '尚未設定';
}

export default function AssistantSettingsSheet({
    visible,
    config,
    onClose,
    onSaved,
}: AssistantSettingsSheetProps) {
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const [draftKey, setDraftKey] = useState('');
    const [draftModel, setDraftModel] = useState(config.model || DEFAULT_AI_MODEL);
    const [revealKey, setRevealKey] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const hasEnvKey = Boolean(readEnvApiKey());

    useEffect(() => {
        if (!visible) return;
        setDraftKey(config.source === 'saved' ? config.apiKey : '');
        setDraftModel(config.model || DEFAULT_AI_MODEL);
        setRevealKey(false);
        setError(null);
    }, [visible, config]);

    const save = async () => {
        if (saving) return;
        setSaving(true);
        setError(null);
        try {
            await saveAiSettings({ apiKey: draftKey, model: draftModel });
            const next = await loadAiConfig();
            onSaved(next);
            onClose();
        } catch {
            setError('儲存失敗，請再試一次。');
        } finally {
            setSaving(false);
        }
    };

    const clearSavedKey = async () => {
        if (saving) return;
        setSaving(true);
        setError(null);
        try {
            await saveAiSettings({ apiKey: '', model: draftModel });
            const next = await loadAiConfig();
            onSaved(next);
            onClose();
        } catch {
            setError('清除失敗，請再試一次。');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <KeyboardAvoidingView
                style={styles.overlay}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <Pressable
                    style={styles.backdrop}
                    onPress={onClose}
                    accessibilityRole="button"
                    accessibilityLabel="關閉設定"
                />
                <BottomSheet maxHeight="92%" style={styles.sheet}>
                    <SheetHeader
                        title="AI 助手設定"
                        subtitle="Groq API・免費模型"
                        onClose={onClose}
                    />
                    <ScrollView
                        contentContainerStyle={styles.body}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.label}>API 金鑰</Text>
                        <View style={styles.inputWrap}>
                            <TextInput
                                value={draftKey}
                                onChangeText={setDraftKey}
                                placeholder={config.source === 'env'
                                    ? `使用 .env.local 的金鑰（${maskApiKey(config.apiKey)}）`
                                    : 'gsk_…'}
                                placeholderTextColor={colors.textMuted}
                                style={styles.input}
                                autoCapitalize="none"
                                autoCorrect={false}
                                secureTextEntry={!revealKey}
                                accessibilityLabel="Groq API 金鑰"
                            />
                            <Pressable
                                onPress={() => setRevealKey(value => !value)}
                                hitSlop={10}
                                style={styles.eyeBtn}
                                accessibilityRole="button"
                                accessibilityLabel={revealKey ? '隱藏金鑰' : '顯示金鑰'}
                            >
                                <Ionicons
                                    name={revealKey ? 'eye-off-outline' : 'eye-outline'}
                                    size={20}
                                    color={colors.onSurfaceVariant}
                                />
                            </Pressable>
                        </View>
                        <Text style={styles.hint}>
                            目前：{maskApiKey(config.apiKey)}（{sourceLabel(config)}）
                        </Text>
                        <Pressable
                            onPress={() => { void Linking.openURL('https://console.groq.com/keys').catch(() => {}); }}
                            style={styles.linkRow}
                            accessibilityRole="link"
                            accessibilityLabel="前往 Groq 取得 API 金鑰"
                        >
                            <Ionicons name="open-outline" size={14} color={colors.primary} />
                            <Text style={styles.linkText}>到 Groq Console 取得金鑰</Text>
                        </Pressable>

                        <Text style={[styles.label, styles.labelSpaced]}>模型</Text>
                        <View style={styles.modelList}>
                            {AI_MODEL_OPTIONS.map(option => {
                                const selected = draftModel === option.id;
                                return (
                                    <Pressable
                                        key={option.id}
                                        onPress={() => setDraftModel(option.id)}
                                        style={({ pressed }) => [
                                            styles.modelRow,
                                            selected && styles.modelRowSelected,
                                            pressed && { opacity: 0.85 },
                                        ]}
                                        accessibilityRole="radio"
                                        accessibilityState={{ selected }}
                                        accessibilityLabel={`${option.label}，${option.hint}`}
                                    >
                                        <View style={styles.modelText}>
                                            <Text style={styles.modelLabel}>{option.label}</Text>
                                            <Text style={styles.modelHint}>{option.hint}</Text>
                                        </View>
                                        <Ionicons
                                            name={selected ? 'radio-button-on' : 'radio-button-off'}
                                            size={20}
                                            color={selected ? colors.primary : colors.outline}
                                        />
                                    </Pressable>
                                );
                            })}
                        </View>

                        <View style={styles.privacyCard}>
                            <Ionicons name="shield-checkmark-outline" size={18} color={colors.green} />
                            <Text style={styles.privacyText}>
                                金鑰只存在這台裝置的 App 檔案區（未加密）；每次提問只傳送月度彙總、分類統計、常用商家與帳戶餘額，
                                不會上傳逐筆交易、備註或發票明細。
                            </Text>
                        </View>

                        {error ? <Text style={styles.error}>{error}</Text> : null}

                        <AppPressable
                            onPress={save}
                            disabled={saving}
                            style={[styles.saveBtn, saving && { opacity: 0.6 }]}
                            haptic="light"
                        >
                            <Text style={styles.saveText}>{saving ? '儲存中…' : '儲存設定'}</Text>
                        </AppPressable>

                        {config.source === 'saved' ? (
                            <AppPressable
                                onPress={clearSavedKey}
                                disabled={saving}
                                style={styles.clearBtn}
                                haptic="none"
                            >
                                <Text style={styles.clearText}>
                                    清除本機金鑰{hasEnvKey ? '（之後改用 .env.local）' : ''}
                                </Text>
                            </AppPressable>
                        ) : null}
                    </ScrollView>
                </BottomSheet>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) =>
    StyleSheet.create({
        overlay: {
            flex: 1,
            justifyContent: 'flex-end',
        },
        backdrop: {
            ...StyleSheet.absoluteFill,
            backgroundColor: colors.scrim,
        },
        sheet: {
            width: '100%',
        },
        body: {
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: 8,
            gap: 8,
        },
        label: {
            ...typography.labelLarge,
            color: colors.onSurface,
        },
        labelSpaced: {
            marginTop: 14,
        },
        inputWrap: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.surfaceContainerHigh,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            ...withContinuousRadius(RADIUS.sm),
            paddingHorizontal: 12,
        },
        input: {
            flex: 1,
            minHeight: 48,
            color: colors.onSurface,
            fontSize: 14,
            paddingVertical: 10,
        },
        eyeBtn: {
            padding: 6,
        },
        hint: {
            fontSize: 12,
            color: colors.textMuted,
            marginTop: 2,
        },
        linkRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            minHeight: 32,
        },
        linkText: {
            fontSize: 12,
            fontWeight: '600',
            color: colors.primary,
        },
        modelList: {
            gap: 8,
        },
        modelRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
            backgroundColor: colors.surfaceContainerHigh,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            ...withContinuousRadius(RADIUS.sm),
        },
        modelRowSelected: {
            borderColor: colors.primary,
            backgroundColor: colors.primaryContainer,
        },
        modelText: {
            flex: 1,
            gap: 2,
        },
        modelLabel: {
            fontSize: 14,
            fontWeight: '700',
            color: colors.onSurface,
        },
        modelHint: {
            fontSize: 12,
            color: colors.onSurfaceVariant,
        },
        privacyCard: {
            flexDirection: 'row',
            gap: 10,
            alignItems: 'flex-start',
            backgroundColor: colors.surfaceContainerHigh,
            ...withContinuousRadius(RADIUS.sm),
            padding: 12,
            marginTop: 14,
        },
        privacyText: {
            flex: 1,
            fontSize: 12,
            lineHeight: 18,
            color: colors.onSurfaceVariant,
        },
        error: {
            fontSize: 13,
            color: colors.red,
        },
        saveBtn: {
            minHeight: 50,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primary,
            ...withContinuousRadius(RADIUS.md),
            marginTop: 8,
        },
        saveText: {
            fontSize: 15,
            fontWeight: '800',
            color: colors.onPrimary,
        },
        clearBtn: {
            minHeight: 40,
            alignItems: 'center',
            justifyContent: 'center',
        },
        clearText: {
            fontSize: 12,
            color: colors.textMuted,
        },
    });
