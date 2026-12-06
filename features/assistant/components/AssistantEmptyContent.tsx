import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import EmptyState from '../../../components/ui/EmptyState';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { ASSISTANT_SUGGESTED_QUESTIONS } from '../../../services/ai/assistantService';
import type { AiConfig } from '../../../services/ai/aiConfig';
import { modelLabel } from './assistantFormat';

interface AssistantEmptyContentProps {
    hasKey: boolean;
    hasData: boolean;
    config: AiConfig;
    onOpenSettings: () => void;
    onSendPreset: (question: string) => void;
}

export default function AssistantEmptyContent({
    hasKey,
    hasData,
    config,
    onOpenSettings,
    onSendPreset,
}: AssistantEmptyContentProps) {
    const router = useRouter();
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <ScrollView
            contentContainerStyle={styles.emptyContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
        >
            <View style={styles.hero}>
                <View style={styles.heroIcon}>
                    <Ionicons name="sparkles" size={28} color={colors.primary} />
                </View>
                <Text style={styles.heroTitle}>把數字交給 App，把解讀交給 AI</Text>
                <Text style={styles.heroBody}>
                    金額、分類與趨勢都由本機的財務服務計算；助手只負責解釋與整理下一步。
                </Text>
            </View>

            {!hasKey ? (
                <Pressable
                    onPress={onOpenSettings}
                    style={({ pressed }) => [styles.setupCard, pressed && { opacity: 0.88 }]}
                    accessibilityRole="button"
                    accessibilityLabel="設定 Groq API 金鑰"
                >
                    <Ionicons name="key-outline" size={22} color={colors.primary} />
                    <View style={styles.setupText}>
                        <Text style={styles.setupTitle}>先設定 Groq API 金鑰</Text>
                        <Text style={styles.setupSub}>
                            免費模型 {modelLabel(config.model)}・金鑰只留在本機
                        </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </Pressable>
            ) : null}

            {hasKey && !hasData ? (
                <EmptyState
                    icon="document-text-outline"
                    title="還沒有可分析的資料"
                    description="先匯入 AndroMoney CSV，助手才能根據你的收支給建議。"
                    actionLabel="前往資料管理"
                    onAction={() => router.push('/upload')}
                />
            ) : (
                <>
                    <Text style={styles.sectionLabel}>試著問</Text>
                    <View style={styles.suggestionList}>
                        {ASSISTANT_SUGGESTED_QUESTIONS.map(question => (
                            <Pressable
                                key={question}
                                onPress={() => onSendPreset(question)}
                                disabled={!hasData}
                                style={({ pressed }) => [
                                    styles.suggestion,
                                    pressed && { opacity: 0.86 },
                                    !hasData && { opacity: 0.5 },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={question}
                            >
                                <Text style={styles.suggestionText}>{question}</Text>
                                <Ionicons
                                    name="arrow-forward"
                                    size={16}
                                    color={colors.primary}
                                />
                            </Pressable>
                        ))}
                    </View>
                </>
            )}

            <View style={styles.privacyNote}>
                <Ionicons name="lock-closed-outline" size={14} color={colors.textMuted} />
                <Text style={styles.privacyText}>
                    僅傳送月度彙總、分類統計、常用商家與帳戶餘額，不含逐筆交易、備註或發票明細。
                </Text>
            </View>

            <Text style={styles.modelNote}>
                目前模型：{modelLabel(config.model)}
            </Text>
        </ScrollView>
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
        emptyContent: {
            paddingHorizontal: 16,
            paddingTop: 20,
            paddingBottom: 24,
            gap: 14,
        },
        hero: {
            alignItems: 'center',
            paddingHorizontal: 8,
            gap: 8,
        },
        heroIcon: {
            width: 60,
            height: 60,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primaryContainer,
            ...withContinuousRadius(30),
            marginBottom: 2,
        },
        heroTitle: {
            fontSize: 20,
            fontWeight: '800',
            color: colors.onSurface,
            textAlign: 'center',
            letterSpacing: -0.3,
        },
        heroBody: {
            fontSize: 13,
            lineHeight: 20,
            color: colors.onSurfaceVariant,
            textAlign: 'center',
        },
        setupCard: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            padding: 14,
            backgroundColor: colors.primaryContainer,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            ...withContinuousRadius(RADIUS.md),
        },
        setupText: {
            flex: 1,
            gap: 2,
        },
        setupTitle: {
            fontSize: 14,
            fontWeight: '700',
            color: colors.onSurface,
        },
        setupSub: {
            fontSize: 12,
            color: colors.onSurfaceVariant,
        },
        sectionLabel: {
            fontSize: 12,
            fontWeight: '800',
            color: colors.onSurfaceVariant,
            letterSpacing: 0.4,
            marginTop: 4,
            marginLeft: 2,
        },
        suggestionList: {
            gap: 8,
        },
        suggestion: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            minHeight: 52,
            paddingHorizontal: 14,
            paddingVertical: 12,
            backgroundColor: colors.surfaceContainer,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            ...withContinuousRadius(RADIUS.md),
        },
        suggestionText: {
            flex: 1,
            fontSize: 14,
            lineHeight: 20,
            color: colors.onSurface,
        },
        privacyNote: {
            flexDirection: 'row',
            gap: 8,
            alignItems: 'flex-start',
            paddingHorizontal: 4,
            marginTop: 6,
        },
        privacyText: {
            flex: 1,
            fontSize: 11,
            lineHeight: 16,
            color: colors.textMuted,
        },
        modelNote: {
            fontSize: 11,
            color: colors.textMuted,
            textAlign: 'center',
        },
    });