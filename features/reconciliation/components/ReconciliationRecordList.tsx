import React, { useMemo } from 'react';
import { View, Text, StyleSheet, type NativeSyntheticEvent, type NativeScrollEvent } from 'react-native';
import { FlashList, type ListRenderItem } from '@shopify/flash-list';
import { Ionicons } from '@expo/vector-icons';
import { AppColors } from '../../../theme';
import { useAppTheme } from '../../../context/ThemeContext';
import { RawRecord } from '../../../types';

const LIST_CONTENT_STYLE = { paddingBottom: 8, flexGrow: 1 } as const;

export const reconKeyExtractor = (record: RawRecord, index: number) =>
  record.id != null && String(record.id).length > 0
    ? String(record.id)
    : `recon-${record['日期']}-${record['金額']}-${index}`;

interface ReconciliationRecordListProps {
  records: RawRecord[];
  renderItem: ListRenderItem<RawRecord>;
  emptyMessage: string;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
}

export default function ReconciliationRecordList({
  records,
  renderItem,
  emptyMessage,
  onScroll,
  scrollEventThrottle,
}: ReconciliationRecordListProps) {
  const { colors, typography } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, typography), [colors, typography]);

  return (
    <View style={styles.listWrap}>
      <FlashList
        data={records}
        renderItem={renderItem}
        keyExtractor={reconKeyExtractor}
        contentContainerStyle={LIST_CONTENT_STYLE}
        onScroll={onScroll}
        scrollEventThrottle={scrollEventThrottle}
        extraData={records}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="document-text-outline" size={40} color={colors.textMuted} />
            <Text style={styles.emptyText}>{emptyMessage}</Text>
          </View>
        }
      />
    </View>
  );
}

const createStyles = (
  colors: AppColors,
  typography: ReturnType<typeof useAppTheme>['typography']
) => StyleSheet.create({
  listWrap: { flex: 1, minHeight: 120 },
  empty: { alignItems: 'center', paddingVertical: 64, gap: 12 },
  emptyText: { ...typography.bodySm, color: colors.textMuted },
});