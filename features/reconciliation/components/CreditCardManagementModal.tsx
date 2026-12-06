import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppColors, RADIUS, SHADOWS, withContinuousRadius } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { useFinanceRecords, useFinanceSettings } from '../../../context/FinanceContext';
import { useRouter } from 'expo-router';
import { reconciliationPath } from '../reconciliationRoutes';
import { getCategoryForAccount } from '../../../services/core/attribution';
import {
  getSettingsForCard,
  getStatementGroupNames,
  getGroupStatementDay,
  applyStatementGroup,
  clearStatementGroup,
  clampStatementDay,
  DEFAULT_STATEMENT_DAY,
} from '../../../services/reconciliation/creditCardSettingsService';
import { CreditCardSettings } from '../../../types';
import ModalBackdrop from '../../../components/ui/ModalBackdrop';
import SheetHeader from '../../../components/ui/SheetHeader';
import SheetHandle from '../../../components/ui/SheetHandle';
import CreditCardSettingsSheet from './CreditCardSettingsSheet';
import StatementGroupEditor from './StatementGroupEditor';
import { createStyles } from './creditCardManagementStyles';

interface CreditCardManagementModalProps {
  visible: boolean;
  onClose: () => void;
}

export default function CreditCardManagementModal({
  visible,
  onClose,
}: CreditCardManagementModalProps) {
  const { colors, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);
  const { records } = useFinanceRecords();
  const {
    personalAccounts,
    sharedAccounts,
    customMappings,
    creditCardSettings,
    saveCreditCardSettings,
  } = useFinanceSettings();
  const router = useRouter();
  const openReconciliation = (card: string) => {
    router.push(reconciliationPath(card) as never);
  };
  const [editingCard, setEditingCard] = useState<string | null>(null);
  const [editingGroup, setEditingGroup] = useState<string | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);

  const allCards = useMemo(() => {
    const accounts = new Set<string>([
      ...personalAccounts,
      ...sharedAccounts,
      ...Object.keys(creditCardSettings),
    ]);
    records.forEach(record => {
      if (record['付款(轉出)']) accounts.add(record['付款(轉出)'].trim());
      if (record['收款(轉入)']) accounts.add(record['收款(轉入)'].trim());
    });
    return Array.from(accounts)
      .filter(name => getCategoryForAccount(name, customMappings) === '信用卡')
      .sort((a, b) => a.localeCompare(b, 'zh-Hant'));
  }, [
    creditCardSettings,
    customMappings,
    personalAccounts,
    records,
    sharedAccounts,
  ]);

  const groups = useMemo(
    () => getStatementGroupNames(creditCardSettings),
    [creditCardSettings]
  );
  const membersByGroup = useMemo(
    () => Object.fromEntries(
      groups.map(group => [
        group,
        allCards.filter(
          card => getSettingsForCard(creditCardSettings, card).statementGroup === group
        ),
      ])
    ) as Record<string, string[]>,
    [allCards, creditCardSettings, groups]
  );
  const ungroupedCards = useMemo(
    () => allCards.filter(
      card => !getSettingsForCard(creditCardSettings, card).statementGroup
    ),
    [allCards, creditCardSettings]
  );
  const availableGroups = groups;

  const saveGroup = (
    originalGroup: string | undefined,
    nextName: string,
    members: string[],
    statementDay: number
  ) => {
    saveCreditCardSettings(applyStatementGroup(
      creditCardSettings,
      members,
      nextName,
      statementDay,
      originalGroup
    ));
  };

  const deleteGroup = (group: string) => {
    saveCreditCardSettings(clearStatementGroup(creditCardSettings, group, allCards));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      presentationStyle="overFullScreen"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <ModalBackdrop colors={colors}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={[styles.container, { paddingBottom: insets.bottom + 8 }]}>
          <SheetHandle />
          <SheetHeader
            title="信用卡對帳設定"
            onClose={onClose}
            style={styles.transparentHeader}
          />

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.overviewCard}>
              <View style={styles.overviewIcon}>
                <Ionicons name="layers-outline" size={22} color={colors.primary} />
              </View>
              <View style={styles.overviewCopy}>
                <Text style={styles.overviewTitle}>{allCards.length} 張信用卡</Text>
                <Text style={styles.overviewSubtitle}>
                  {groups.length} 個帳單群組 · 同群組共用結帳日
                </Text>
              </View>
            </View>

            <Pressable
              style={styles.addGroupButton}
              onPress={() => setCreatingGroup(true)}
              accessibilityRole="button"
              accessibilityLabel="新增帳單群組"
            >
              <Ionicons name="add-circle-outline" size={19} color={colors.primary} />
              <Text style={styles.addGroupText}>新增帳單群組</Text>
            </Pressable>

            {groups.map(group => {
              const members = membersByGroup[group] || [];
              const dayInfo = getGroupStatementDay(creditCardSettings, members);
              return (
              <View key={group} style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={styles.sectionTitleWrap}>
                    <Ionicons name="documents-outline" size={17} color={colors.primary} />
                    <Text style={styles.sectionTitle} numberOfLines={1}>{group}</Text>
                    <Text style={styles.countBadge}>{members.length}</Text>
                  </View>
                  <View style={styles.groupActions}>
                    <Pressable
                      style={styles.editGroupButton}
                      onPress={() => setEditingGroup(group)}
                      accessibilityRole="button"
                      accessibilityLabel={`編輯群組 ${group}`}
                    >
                      <Text style={styles.editGroupText}>編輯</Text>
                    </Pressable>
                    <Pressable
                      style={styles.startReconButton}
                      onPress={() => {
                        if (members[0]) openReconciliation(members[0]);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`開始對帳 ${group}`}
                    >
                      <Ionicons name="checkmark-done-outline" size={16} color={colors.textWhite} />
                      <Text style={styles.startReconText}>開始對帳</Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={[styles.groupMeta, dayInfo.inconsistent && styles.groupMetaWarn]}>
                  {dayInfo.inconsistent
                    ? `結帳日不一致：${dayInfo.days.join('、')} 日（建議編輯統一）`
                    : `共用結帳日：每月 ${dayInfo.statementDay} 日`}
                </Text>
                <View style={styles.listCard}>
                  {members.map((card, index) => {
                    const settings = getSettingsForCard(creditCardSettings, card);
                    return (
                      <React.Fragment key={card}>
                        {index > 0 ? <View style={styles.divider} /> : null}
                        <Pressable
                          style={styles.cardRow}
                          onPress={() => setEditingCard(card)}
                        >
                          <View style={styles.cardIcon}>
                            <Ionicons name="card-outline" size={18} color={colors.primary} />
                          </View>
                          <View style={styles.cardCopy}>
                            <Text style={styles.cardName}>{card}</Text>
                            <Text style={styles.cardMeta}>每月 {settings.statementDay} 日</Text>
                          </View>
                          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                        </Pressable>
                      </React.Fragment>
                    );
                  })}
                </View>
              </View>
              );
            })}

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <Ionicons name="card-outline" size={17} color={colors.textMuted} />
                  <Text style={styles.sectionTitle} numberOfLines={1}>未加入群組</Text>
                  <Text style={styles.countBadge}>{ungroupedCards.length}</Text>
                </View>
              </View>
              <View style={styles.listCard}>
                {ungroupedCards.length > 0 ? ungroupedCards.map((card, index) => {
                  const settings = getSettingsForCard(creditCardSettings, card);
                  return (
                    <React.Fragment key={card}>
                      {index > 0 ? <View style={styles.divider} /> : null}
                      <View style={styles.cardRow}>
                        <Pressable
                          style={styles.cardMainPress}
                          onPress={() => setEditingCard(card)}
                        >
                          <View style={styles.cardIcon}>
                            <Ionicons name="card-outline" size={18} color={colors.textMuted} />
                          </View>
                          <View style={styles.cardCopy}>
                            <Text style={styles.cardName}>{card}</Text>
                            <Text style={styles.cardMeta}>每月 {settings.statementDay} 日結帳</Text>
                          </View>
                        </Pressable>
                        <Pressable
                          style={styles.soloReconButton}
                          onPress={() => openReconciliation(card)}
                          accessibilityLabel={`開始對帳 ${card}`}
                        >
                          <Text style={styles.soloReconText}>對帳</Text>
                        </Pressable>
                      </View>
                    </React.Fragment>
                  );
                }) : (
                  <Text style={styles.emptyText}>所有信用卡都已加入帳單群組</Text>
                )}
              </View>
            </View>
          </ScrollView>
        </View>

        {editingCard ? (
          <CreditCardSettingsSheet
            visible
            onClose={() => setEditingCard(null)}
            cardName={editingCard}
            initial={getSettingsForCard(creditCardSettings, editingCard)}
            availableGroups={availableGroups}
            groupMemberCount={
              getSettingsForCard(creditCardSettings, editingCard).statementGroup
                ? (membersByGroup[getSettingsForCard(creditCardSettings, editingCard).statementGroup!] || []).length
                : 1
            }
            onSave={(settings: CreditCardSettings) => {
              if (settings.statementGroup) {
                const members = Array.from(new Set([
                  editingCard,
                  ...(membersByGroup[settings.statementGroup] || []),
                ]));
                saveCreditCardSettings(applyStatementGroup(
                  creditCardSettings,
                  members,
                  settings.statementGroup,
                  settings.statementDay,
                  getSettingsForCard(creditCardSettings, editingCard).statementGroup
                ));
              } else {
                saveCreditCardSettings({
                  ...creditCardSettings,
                  [editingCard]: settings,
                });
              }
            }}
          />
        ) : null}

        <StatementGroupEditor
          visible={creatingGroup}
          onClose={() => setCreatingGroup(false)}
          allCards={allCards}
          initialMembers={[]}
          onSave={(name, members, statementDay) => saveGroup(undefined, name, members, statementDay)}
        />

        {editingGroup ? (
          <StatementGroupEditor
            visible
            onClose={() => setEditingGroup(null)}
            allCards={allCards}
            initialName={editingGroup}
            initialMembers={membersByGroup[editingGroup] || []}
            initialStatementDay={getGroupStatementDay(
              creditCardSettings,
              membersByGroup[editingGroup] || []
            ).statementDay}
            onSave={(name, members, statementDay) => saveGroup(editingGroup, name, members, statementDay)}
            onDelete={() => deleteGroup(editingGroup)}
          />
        ) : null}
      </ModalBackdrop>
    </Modal>
  );
}

