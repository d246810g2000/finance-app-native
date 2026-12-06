import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router/react-navigation';
import { useFinanceRecords, useFinanceSettings } from '../../context/FinanceContext';
import { useAppTheme } from '../../context/ThemeContext';
import { useFocusedMemo } from '../../hooks/useFocusedMemo';
import AssistantChromeHeader from '../../components/assistant/AssistantChromeHeader';
import AssistantComposer from '../../components/assistant/AssistantComposer';
import AssistantEmptyContent from '../../components/assistant/AssistantEmptyContent';
import AssistantLoadingView from '../../components/assistant/AssistantLoadingView';
import AssistantMessageList from '../../components/assistant/AssistantMessageList';
import AssistantSettingsSheet from '../../components/assistant/AssistantSettingsSheet';
import { cleanAnswer, periodLabel } from '../../components/assistant/assistantFormat';
import { makeId, MAX_INPUT_CHARS, type ChatEntry } from '../../components/assistant/assistantTypes';
import { AppColors } from '../../theme';
import {
    loadAiConfig,
    resolveAiConfig,
    type AiConfig,
} from '../../services/ai/aiConfig';
import { describeAiError, type ChatMessage } from '../../services/ai/aiClient';
import {
    buildAssistantContext,
    hasAssistantData,
} from '../../services/ai/aiContext';
import { askAssistant } from '../../services/ai/assistantService';

export default function AssistantScreen() {
    const isFocused = useIsFocused();
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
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
    const periodSubtitle = useMemo(() => periodLabel(context), [context]);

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

    const openSettings = useCallback(() => {
        setSettingsVisible(true);
    }, []);

    const dismissError = useCallback(() => {
        setError(null);
    }, []);

    const handleSend = useCallback(() => {
        send();
    }, [send]);

    const handleSendPreset = useCallback((question: string) => {
        send(question);
    }, [send]);

    return (
        <View style={styles.screen}>
            <AssistantChromeHeader
                periodSubtitle={periodSubtitle}
                showClearChat={messages.length > 0}
                onClearChat={clearChat}
                onOpenSettings={openSettings}
            />

            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 96 : 0}
            >
                {isLoading ? (
                    <AssistantLoadingView />
                ) : messages.length === 0 ? (
                    <AssistantEmptyContent
                        hasKey={hasKey}
                        hasData={hasData}
                        config={effectiveConfig}
                        onOpenSettings={openSettings}
                        onSendPreset={handleSendPreset}
                    />
                ) : (
                    <AssistantMessageList
                        scrollRef={scrollRef}
                        messages={messages}
                        isSending={isSending}
                        error={error}
                        canRetry={Boolean(lastRequestRef.current)}
                        onRetry={retry}
                        onDismissError={dismissError}
                    />
                )}

                <AssistantComposer
                    input={input}
                    onChangeInput={setInput}
                    hasData={hasData}
                    hasKey={hasKey}
                    isSending={isSending}
                    onSend={handleSend}
                    onStop={stop}
                />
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

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
        screen: {
            flex: 1,
            backgroundColor: colors.surface,
        },
        flex: {
            flex: 1,
        },
    });