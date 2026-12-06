import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import PageChrome from '../../../components/layout/PageChrome';
import IconCircle from '../../../components/ui/IconCircle';
import { useAppTheme } from '../../../context/ThemeContext';
import { AppColors, RADIUS, withContinuousRadius } from '../../../theme';

interface AssistantChromeHeaderProps {
    periodSubtitle: string;
    showClearChat: boolean;
    onClearChat: () => void;
    onOpenSettings: () => void;
}

export default function AssistantChromeHeader({
    periodSubtitle,
    showClearChat,
    onClearChat,
    onOpenSettings,
}: AssistantChromeHeaderProps) {
    const { colors } = useAppTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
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
                        {periodSubtitle}
                    </Text>
                </View>
                {showClearChat ? (
                    <Pressable
                        onPress={onClearChat}
                        hitSlop={8}
                        style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                        accessibilityRole="button"
                        accessibilityLabel="清除對話"
                    >
                        <Ionicons name="trash-outline" size={18} color={colors.onSurfaceVariant} />
                    </Pressable>
                ) : null}
                <Pressable
                    onPress={onOpenSettings}
                    hitSlop={8}
                    style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                    accessibilityRole="button"
                    accessibilityLabel="AI 助手設定"
                >
                    <Ionicons name="settings-outline" size={19} color={colors.onSurfaceVariant} />
                </Pressable>
            </View>
        </PageChrome>
    );
}

const createStyles = (colors: AppColors) =>
    StyleSheet.create({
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
    });