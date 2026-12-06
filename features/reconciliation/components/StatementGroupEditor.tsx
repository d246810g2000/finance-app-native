import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../../context/ThemeContext';
import {
  clampStatementDay,
  DEFAULT_STATEMENT_DAY,
} from '../../../services/reconciliation/creditCardSettingsService';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import SheetHeader from '../../../components/ui/SheetHeader';
import SheetHandle from '../../../components/ui/SheetHandle';
import { createStyles } from './creditCardManagementStyles';

export interface StatementGroupEditorProps {
  visible: boolean;
  onClose: () => void;
  allCards: string[];
  initialName?: string;
  initialMembers: string[];
  initialStatementDay?: number;
  onSave: (name: string, members: string[], statementDay: number) => void;
  onDelete?: () => void;
}

export default function StatementGroupEditor({
  visible,
  onClose,
  allCards,
  initialName = '',
  initialMembers,
  initialStatementDay = 15,
  onSave,
  onDelete,
}: StatementGroupEditorProps) {
  const { colors, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const [name, setName] = useState(initialName);
  const [dayText, setDayText] = useState(String(initialStatementDay));
  const [selected, setSelected] = useState<Set<string>>(new Set(initialMembers));

  useEffect(() => {
    if (!visible) return;
    setName(initialName);
    setDayText(String(initialStatementDay));
    setSelected(new Set(initialMembers));
  }, [initialMembers, initialName, initialStatementDay, visible]);

  const toggleCard = (cardName: string) => {
    setSelected(previous => {
      const next = new Set(previous);
      if (next.has(cardName)) next.delete(cardName);
      else next.add(cardName);
      return next;
    });
  };

  const submit = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('請輸入群組名稱', '例如「玉山銀行帳單」。');
      return;
    }
    if (selected.size === 0) {
      Alert.alert('請選擇信用卡', '帳單群組至少需要一張信用卡。');
      return;
    }
    onSave(
      trimmedName,
      Array.from(selected),
      clampStatementDay(parseInt(dayText, 10) || DEFAULT_STATEMENT_DAY)
    );
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <ModalBackdrop colors={colors}>
        <Pressable
          style={styles.dismissArea}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="關閉"
        />
        <View style={[styles.editorSheet, { paddingBottom: insets.bottom + 16 }]}>
          <SheetHandle />
          <SheetHeader
            title={initialName ? '編輯帳單群組' : '新增帳單群組'}
            onClose={onClose}
            style={styles.transparentHeader}
          />

          <Text style={styles.fieldLabel}>群組名稱</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={styles.textInput}
            placeholder="例如：玉山銀行帳單"
            placeholderTextColor={colors.textMuted}
            autoFocus={!initialName}
            autoCorrect={false}
            accessibilityLabel="群組名稱"
          />

          <Text style={styles.fieldLabel}>共用結帳日</Text>
          <View style={styles.dayRow}>
            <TextInput
              value={dayText}
              onChangeText={setDayText}
              style={styles.dayInput}
              keyboardType="number-pad"
              maxLength={2}
              selectTextOnFocus
              placeholder="15"
              placeholderTextColor={colors.textMuted}
              accessibilityLabel="共用結帳日"
            />
            <Text style={styles.daySuffix}>日</Text>
          </View>
          <Text style={styles.helper}>
            同一銀行帳單的卡片應共用同一個結帳日，儲存後會同步到所有成員。
          </Text>

          <Text style={styles.fieldLabel}>這張帳單包含的信用卡</Text>
          <Text style={styles.helper}>
            可一次勾選多張卡，之後一起對帳。
          </Text>
          <ScrollView style={styles.cardPicker} nestedScrollEnabled>
            {allCards.map(card => {
              const checked = selected.has(card);
              return (
                <Pressable
                  key={card}
                  style={[styles.pickerRow, checked && styles.pickerRowActive]}
                  onPress={() => toggleCard(card)}
                  accessibilityRole="checkbox"
                  accessibilityLabel={card}
                  accessibilityState={{ checked }}
                >
                  <View style={[styles.checkbox, checked && styles.checkboxActive]}>
                    {checked ? <Ionicons name="checkmark" size={15} color={colors.onPrimary} /> : null}
                  </View>
                  <Text style={styles.pickerName}>{card}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.editorActions}>
            {onDelete ? (
              <Pressable
                style={styles.deleteButton}
                onPress={() => {
                  Alert.alert('刪除帳單群組', '卡片會保留，只會移除群組設定。', [
                    { text: '取消', style: 'cancel' },
                    {
                      text: '刪除',
                      style: 'destructive',
                      onPress: () => {
                        onDelete();
                        onClose();
                      },
                    },
                  ]);
                }}
              >
                <Text style={styles.deleteButtonText}>刪除群組</Text>
              </Pressable>
            ) : null}
            <Pressable style={styles.primaryButton} onPress={submit}>
              <Text style={styles.primaryButtonText}>儲存群組</Text>
            </Pressable>
          </View>
        </View>
      </ModalBackdrop>
    </Modal>
  );
}

