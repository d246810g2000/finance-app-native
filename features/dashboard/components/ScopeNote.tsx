import React, { memo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AppColors } from '../../../theme';
import type { DashboardStyles } from './dashboardStyles';

interface ScopeNoteProps {
    colors: AppColors;
    styles: DashboardStyles;
    splitProjects?: string[];
}

/** 收支口徑說明：預設收合，展開才顯示細則。 */
export const ScopeNote = memo(function ScopeNote({
    colors,
    styles,
    splitProjects,
}: ScopeNoteProps) {
    const [expanded, setExpanded] = useState(false);
    const splitLabel = splitProjects && splitProjects.length > 0
        ? splitProjects.join('、')
        : '尚未在預算設定勾選';

    return (
        <View style={styles.scopeNoteWrap}>
            <Pressable
                onPress={() => setExpanded((value) => !value)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel="收支口徑說明"
                style={({ pressed }) => [styles.scopeNoteHeader, pressed && { opacity: 0.7 }]}
            >
                <Ionicons name="information-circle-outline" size={16} color={colors.onSurfaceVariant} />
                <Text style={styles.scopeNoteTitle}>收支已按個人份額計算</Text>
                <Ionicons
                    name={expanded ? 'chevron-up' : 'chevron-down'}
                    size={14}
                    color={colors.textMuted}
                />
            </Pressable>
            {expanded ? (
                <View style={styles.scopeNoteBody}>
                    <Text style={styles.scopeNoteLine}>收入只算所得；代付回款、期初餘額、轉帳不計入。</Text>
                    <Text style={styles.scopeNoteLine}>支出不含代付與轉帳，代墊未收回另外在健檢頁顯示。</Text>
                    <Text style={styles.scopeNoteLine}>分帳專案（{splitLabel}）以 50% 計入。</Text>
                    <Text style={styles.scopeNoteLine}>投資股票只有進共享帳戶時才折半。</Text>
                    <Text style={styles.scopeNoteLine}>帳戶餘額與淨資產永遠是實際金額。</Text>
                    <Text style={styles.scopeNoteLine}>現金結餘率＝（收入 − 支出）÷ 收入。</Text>
                </View>
            ) : null}
        </View>
    );
});

export default ScopeNote;
