import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router/react-navigation';
import { useRouter } from 'expo-router';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import PageChrome from '../../components/layout/PageChrome';
import EmptyState from '../../components/ui/EmptyState';
import IconCircle from '../../components/ui/IconCircle';
import AssistantSettingsSheet from '../../components/assistant/AssistantSettingsSheet';
import { AppColors, RADIUS, withContinuousRadius } from '../../theme';
import {
    AI_MODEL_OPTIONS,
    loadAiConfig,
    resolveAiConfig,
    type AiConfig,
} from '../../services/ai/aiConfig';
import { describeAiError, type ChatMessage } from '../../services/ai/aiClient';
import {
    buildAssistantContext,
    hasAssistantData,
    type AssistantContext,
} from '../../services/ai/aiContext';
import {
    ASSISTANT_SUGGESTED_QUESTIONS,
    askAssistant,
} from '../../services/ai/assistantService';
import { formatInteger } from '../../utils/format';

type ChatEntry = {
    id: string;
    role: 'user' | 'assistant';
    content: string;
};

const MAX_INPUT_CHARS = 1000;

function makeId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** 手機畫面用純文字：拿掉模型偶爾吐出的 Markdown 標記。 */
function cleanAnswer(text: string): string {
    return text
        .replace(/```[a-zA-Z]*\n?/g, '')
        .replace(/```/g, '')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim();
}

function modelLabel(modelId: string): string {
    return AI_MODEL_OPTIONS.find(option => option.id === modelId)?.label ?? modelId;
}

function periodLabel(context: AssistantContext): string {
    if (!context.period.window) return '尚無資料';
    return `${context.period.window}・${formatInteger(context.period.recordCount)} 筆`;
}

type AssistantStyles = ReturnType<typeof createStyles>;

/**
 * 對話氣泡。輸入框每次按鍵都會重繪整個畫面，
 * 若直接 inline map 出氣泡，所有歷史訊息都會跟著重新 render 一次，
 * 因此在 module scope 抽成 memo 元件。
 */
const ChatBubble = memo(function ChatBubble({
    role,
    content,
    styles,
}: {
    role: 'user' | 'assistant';
    content: string;
    styles: AssistantStyles;
}) {
    const isUser = role === 'user';
    return (
        <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
            <Text selectable style={isUser ? styles.userText : styles.assistantText}>
                {content}
            </Text>
        </View>
    );
});

export default function AssistantScreen() {
    const router = useRouter();
    const isFocused = useIsFocused();
    const { colors, typography } = useAppTheme();
    const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
    const { recordIndex, isLoading } = useFinanceRecords();
    const { excludedAccounts, customMappings, budgetConfig, budgets } = useFinanceSettings();

    const [config, setConfig] = useState<AiConfig | null>(null);
    const [messages, setMessages] = useState<ChatEntry[]>([]);
    const [input, setInput] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [settingsVisible, setSettingsVisible] = useState(false);

    const scrollRef = useRef<ScrollView>(null);
    const abortRef = useRef<AbortController | null>(null);
    const lastRequestRef = useRef<{ question: string; history: ChatMessage[] } | null>(null);

    useEffect(() => {
        let active = true;
        loadAiConfig()
            .then(next => { if (active) setConfig(next); })
            .catch(() => { if (active) setConfig(resolveAiConfig()); });
        return () => { active = false; };
    }, []);

    // 離開分頁時保留上次結果，回來再重算，避免每次 render 掃 7k 筆。
    const context = useFocusedMemo(
        isFocused,
        () => buildAssistantContext({
            index: recordIndex,
            excludedAccounts,
            customMappings,
            budgetConfig,
            budgets,
        }),
        [recordIndex, excludedAccounts, customMappings, budgetConfig, budgets],
    );

    const effectiveConfig = useMemo(
        () => config ?? resolveAiConfig(),
        [config],
    );
    const hasKey = Boolean(effectiveConfig.apiKey);
    const hasData = hasAssistantData(context);

    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            scrollRef.current?.scrollToEnd({ animated: true });
        });
        return () => cancelAnimationFrame(frame);
    }, [messages, isSending, error]);

    useEffect(() => () => {
        abortRef.current?.abort();
    }, []);

    const runRequest = useCallback(async (
        question: string,
        history: ChatMessage[],
        appendUserMessage: boolean,
    ) => {
        if (!effectiveConfig.apiKey) {
            setSettingsVisible(true);
            return;
        }

        setError(null);
        setInput('');
        if (appendUserMessage) {
            setMessages(prev => [...prev, { id: makeId(), role: 'user', content: question }]);
        }

        const controller = new AbortController();
        abortRef.current = controller;
        lastRequestRef.current = { question, history };
        setIsSending(true);

        try {
            const answer = await askAssistant({
                question,
                context,
                config: effectiveConfig,
                history,
                signal: controller.signal,
            });
            setMessages(prev => [...prev, {
                id: makeId(),
                role: 'assistant',
                content: cleanAnswer(answer),
            }]);
            lastRequestRef.current = null;
        } catch (requestError) {
            if (controller.signal.aborted) return;
            setError(describeAiError(requestError));
        } finally {
            if (abortRef.current === controller) abortRef.current = null;
            setIsSending(false);
        }
    }, [context, effectiveConfig]);

    const send = useCallback((preset?: string) => {
        if (isSending) return;
        if (!effectiveConfig.apiKey) {
            setSettingsVisible(true);
            return;
        }
        if (!hasData) {
            setError('目前沒有可分析的交易資料，請先到「資料管理」匯入 CSV。');
            return;
        }
        const question = (preset ?? input).trim().slice(0, MAX_INPUT_CHARS);
        if (!question) return;

        const history: ChatMessage[] = messages
            .slice(-10)
            .map(message => ({ role: message.role, content: message.content }));

        void runRequest(question, history, true);
    }, [effectiveConfig.apiKey, hasData, input, isSending, messages, runRequest]);

    const retry = useCallback(() => {
        const last = lastRequestRef.current;
        if (!last || isSending) return;
        void runRequest(last.question, last.history, false);
    }, [isSending, runRequest]);

    const stop = useCallback(() => {
        abortRef.current?.abort();
        abortRef.current = null;
        setIsSending(false);
    }, []);

    const clearChat = useCallback(() => {
        if (isSending) stop();
        setMessages([]);
        setError(null);
        lastRequestRef.current = null;
    }, [isSending, stop]);

    return (
        <View style={styles.screen}>
            <PageChrome>
                <View style={styles.chromeRow}>
                    <IconCircle
                        name="sparkles"
                        color={colors.primary}
                        backgroundColor={colors.primaryContainer}
                        size={38}
                        iconSize={19}
                    />
                    <View style={styles.chromeText}>
                        <Text style={styles.chromeTitle}>以本機統計回答</Text>
                        <Text style={styles.chromeSub} numberOfLines={1}>
                            {periodLabel(context)}
                        </Text>
                    </View>
                    {messages.length > 0 ? (
                        <Pressable
                            onPress={clearChat}
                            hitSlop={8}
                            style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                            accessibilityRole="button"
                            accessibilityLabel="清除對話"
                        >
                            <Ionicons name="trash-outline" size={18} color={colors.onSurfaceVariant} />
                        </Pressable>
                    ) : null}
                    <Pressable
                        onPress={() => setSettingsVisible(true)}
                        hitSlop={8}
                        style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                        accessibilityRole="button"
                        accessibilityLabel="AI 助手設定"
                    >
                        <Ionicons name="settings-outline" size={19} color={colors.onSurfaceVariant} />
                    </Pressable>
                </View>
            </PageChrome>

            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}
            >
                {isLoading ? (
                    <View style={styles.loadingWrap}>
                        <ActivityIndicator color={colors.primary} />
                        <Text style={styles.loadingText}>正在載入交易資料…</Text>
                    </View>
                ) : messages.length === 0 ? (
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
                                onPress={() => setSettingsVisible(true)}
                                style={({ pressed }) => [styles.setupCard, pressed && { opacity: 0.88 }]}
                                accessibilityRole="button"
                                accessibilityLabel="設定 Groq API 金鑰"
                            >
                                <Ionicons name="key-outline" size={22} color={colors.primary} />
                                <View style={styles.setupText}>
                                    <Text style={styles.setupTitle}>先設定 Groq API 金鑰</Text>
                                    <Text style={styles.setupSub}>
                                        免費模型 {modelLabel(effectiveConfig.model)}・金鑰只留在本機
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
                                            onPress={() => send(question)}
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
                            目前模型：{modelLabel(effectiveConfig.model)}
                        </Text>
                    </ScrollView>
                ) : (
                    <ScrollView
                        ref={scrollRef}
                        contentContainerStyle={styles.messagesContent}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        {messages.map(message => (
                            <ChatBubble
                                key={message.id}
                                role={message.role}
                                content={message.content}
                                styles={styles}
                            />
                        ))}

                        {isSending ? (
                            <View style={[styles.bubble, styles.assistantBubble, styles.typingBubble]}>
                                <ActivityIndicator size="small" color={colors.primary} />
                                <Text style={styles.typingText}>正在整理你的數據…</Text>
                            </View>
                        ) : null}

                        {error ? (
                            <View style={styles.errorCard}>
                                <View style={styles.errorRow}>
                                    <Ionicons name="alert-circle-outline" size={18} color={colors.red} />
                                    <Text style={styles.errorText}>{error}</Text>
                                </View>
                                <View style={styles.errorActions}>
                                    {lastRequestRef.current ? (
                                        <Pressable
                                            onPress={retry}
                                            style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.85 }]}
                                            accessibilityRole="button"
                                            accessibilityLabel="重試"
                                        >
                                            <Text style={styles.retryText}>重試</Text>
                                        </Pressable>
                                    ) : null}
                                    <Pressable
                                        onPress={() => setError(null)}
                                        hitSlop={8}
                                        accessibilityRole="button"
                                        accessibilityLabel="關閉錯誤訊息"
                                    >
                                        <Text style={styles.dismissText}>關閉</Text>
                                    </Pressable>
                                </View>
                            </View>
                        ) : null}
                    </ScrollView>
                )}

                <View style={styles.inputBar}>
                    <TextInput
                        value={input}
                        onChangeText={setInput}
                        placeholder={
                            !hasData
                                ? '請先匯入交易資料'
                                : hasKey
                                    ? '問問這個月的支出、儲蓄率或投資集中度…'
                                    : '先設定 API 金鑰'
                        }
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                        multiline
                        maxLength={MAX_INPUT_CHARS}
                        editable={!isSending && hasData}
                        accessibilityLabel="輸入財務問題"
                    />
                    <Pressable
                        onPress={isSending ? stop : () => send()}
                        disabled={!isSending && !hasData}
                        style={({ pressed }) => [
                            styles.sendBtn,
                            !isSending && (!input.trim() || !hasData) && styles.sendBtnIdle,
                            pressed && { opacity: 0.85 },
                        ]}
                        accessibilityRole="button"
                        accessibilityLabel={isSending ? '停止回答' : '送出問題'}
                    >
                        <Ionicons
                            name={isSending ? 'stop' : 'arrow-up'}
                            size={20}
                            color={colors.onPrimary}
                        />
                    </Pressable>
                </View>
                <Text style={styles.disclaimer}>
                    AI 可能出錯；重要決策請以 App 內的原始數字為準。
                </Text>
            </KeyboardAvoidingView>

            <AssistantSettingsSheet
                visible={settingsVisible}
                config={effectiveConfig}
                onClose={() => setSettingsVisible(false)}
                onSaved={setConfig}
            />
        </View>
    );
}

const createStyles = (colors: AppColors, typography: ReturnType<typeof useAppTheme>['typography']) =>
    StyleSheet.create({
        screen: {
            flex: 1,
            backgroundColor: colors.surface,
        },
        flex: {
            flex: 1,
        },
        chromeRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
        },
        chromeText: {
            flex: 1,
            minWidth: 0,
            gap: 2,
        },
        chromeTitle: {
            fontSize: 14,
            fontWeight: '700',
            color: colors.onSurface,
        },
        chromeSub: {
            fontSize: 12,
            color: colors.textMuted,
        },
        iconBtn: {
            width: 36,
            height: 36,
            alignItems: 'center',
            justifyContent: 'center',
            ...withContinuousRadius(RADIUS.full),
            backgroundColor: colors.surfaceContainerHigh,
        },
        iconBtnPressed: {
            opacity: 0.8,
        },
        loadingWrap: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
        },
        loadingText: {
            fontSize: 13,
            color: colors.textMuted,
        },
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
        messagesContent: {
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 16,
            gap: 10,
        },
        bubble: {
            maxWidth: '88%',
            paddingHorizontal: 14,
            paddingVertical: 10,
        },
        userBubble: {
            alignSelf: 'flex-end',
            backgroundColor: colors.primary,
            borderTopLeftRadius: RADIUS.lg,
            borderTopRightRadius: RADIUS.lg,
            borderBottomLeftRadius: RADIUS.lg,
            borderBottomRightRadius: RADIUS.xs,
        },
        assistantBubble: {
            alignSelf: 'flex-start',
            backgroundColor: colors.surfaceContainer,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            borderTopLeftRadius: RADIUS.lg,
            borderTopRightRadius: RADIUS.lg,
            borderBottomRightRadius: RADIUS.lg,
            borderBottomLeftRadius: RADIUS.xs,
        },
        userText: {
            fontSize: 15,
            lineHeight: 22,
            color: colors.onPrimary,
        },
        assistantText: {
            fontSize: 15,
            lineHeight: 23,
            color: colors.onSurface,
        },
        typingBubble: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
        },
        typingText: {
            fontSize: 13,
            color: colors.onSurfaceVariant,
        },
        errorCard: {
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.red,
            backgroundColor: colors.errorContainer,
            ...withContinuousRadius(RADIUS.md),
            padding: 12,
            gap: 8,
        },
        errorRow: {
            flexDirection: 'row',
            gap: 8,
            alignItems: 'flex-start',
        },
        errorText: {
            flex: 1,
            fontSize: 13,
            lineHeight: 19,
            color: colors.onSurface,
        },
        errorActions: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 16,
            paddingLeft: 26,
        },
        retryBtn: {
            paddingHorizontal: 12,
            paddingVertical: 6,
            backgroundColor: colors.primaryContainer,
            ...withContinuousRadius(RADIUS.full),
        },
        retryText: {
            fontSize: 12,
            fontWeight: '700',
            color: colors.onPrimaryContainer,
        },
        dismissText: {
            fontSize: 12,
            color: colors.textMuted,
        },
        inputBar: {
            flexDirection: 'row',
            alignItems: 'flex-end',
            gap: 8,
            paddingHorizontal: 12,
            paddingTop: 8,
            paddingBottom: 6,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.outlineVariant,
            backgroundColor: colors.surfaceContainer,
        },
        input: {
            flex: 1,
            minHeight: 44,
            maxHeight: 120,
            paddingHorizontal: 14,
            paddingTop: 11,
            paddingBottom: 11,
            fontSize: 15,
            lineHeight: 21,
            color: colors.onSurface,
            backgroundColor: colors.surfaceContainerHigh,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: colors.outlineVariant,
            ...withContinuousRadius(RADIUS.lg),
        },
        sendBtn: {
            width: 44,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.primary,
            ...withContinuousRadius(RADIUS.full),
        },
        sendBtnIdle: {
            opacity: 0.45,
        },
        disclaimer: {
            fontSize: 10,
            color: colors.textMuted,
            textAlign: 'center',
            paddingBottom: 6,
            paddingHorizontal: 16,
        },
    });
