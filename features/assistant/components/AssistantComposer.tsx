import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';
import { MAX_INPUT_CHARS } from './assistantTypes';

interface AssistantComposerProps {
    input: string;
    onChangeInput: (text: string) => void;
    hasData: boolean;
    hasKey: boolean;
    isSending: boolean;
    onSend: () => void;
    onStop: () => void;
}

export default function AssistantComposer({
    input,
    onChangeInput,
    hasData,
    hasKey,
    isSending,
    onSend,
    onStop,
}: AssistantComposerProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    const placeholder = !hasData
        ? '請先匯入交易資料'
        : hasKey
            ? '問問這個月的支出、儲蓄率或投資集中度…'
            : '先設定 API 金鑰';

    return (
        <>
            <View style={styles.inputBar}>
                <TextInput
                    value={input}
                    onChangeText={onChangeInput}
                    placeholder={placeholder}
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    multiline
                    maxLength={MAX_INPUT_CHARS}
                    editable={!isSending && hasData}
                    accessibilityLabel="輸入財務問題"
                />
                <Pressable
                    onPress={isSending ? onStop : onSend}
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
        </>
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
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