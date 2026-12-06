import React, { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppColors, RADIUS } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';

/**
 * 對話氣泡。輸入框每次按鍵都會重繪整個畫面，
 * 若直接 inline map 出氣泡，所有歷史訊息都會跟著重新 render 一次，
 * 因此在 module scope 抽成 memo 元件。
 */
const ChatBubble = memo(function ChatBubble({
    role,
    content,
}: {
    role: 'user' | 'assistant';
    content: string;
}) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const isUser = role === 'user';
    return (
        <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
            <Text selectable style={isUser ? styles.userText : styles.assistantText}>
                {content}
            </Text>
        </View>
    );
});

export default ChatBubble;

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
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
    });