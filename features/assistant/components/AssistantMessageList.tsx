import React, { useMemo } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
    type ScrollView as ScrollViewType,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import ChatBubble from './ChatBubble';
import type { ChatEntry } from './assistantTypes';

interface AssistantMessageListProps {
    scrollRef: React.RefObject<ScrollViewType | null>;
    messages: ChatEntry[];
    isSending: boolean;
    error: string | null;
    canRetry: boolean;
    onRetry: () => void;
    onDismissError: () => void;
}

export default function AssistantMessageList({
    scrollRef,
    messages,
    isSending,
    error,
    canRetry,
    onRetry,
    onDismissError,
}: AssistantMessageListProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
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
                        {canRetry ? (
                            <Pressable
                                onPress={onRetry}
                                style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.85 }]}
                                accessibilityRole="button"
                                accessibilityLabel="重試"
                            >
                                <Text style={styles.retryText}>重試</Text>
                            </Pressable>
                        ) : null}
                        <Pressable
                            onPress={onDismissError}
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
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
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
    });