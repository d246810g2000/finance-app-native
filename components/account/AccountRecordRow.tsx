import React, { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AppColors } from '../../theme';
import { parseFormattedDate, zeroPadDate } from '../../utils/dateUtils';
import { formatNumber } from '../../utils/format';
import type { AccountDisplayRecord } from '../../viewModels/accountDetailViewModel';

type Styles = {
  recordRow: object;
  iconContainer: object;
  recordMain: object;
  recordTitle: object;
  recordDate: object;
  recordRight: object;
  amountBalanceRow: object;
  recordAmount: object;
  recordBalance: object;
  recordTarget: object;
};

type Props = {
  item: AccountDisplayRecord;
  accountName: string;
  colors: AppColors;
  styles: Styles;
  onPress: (item: AccountDisplayRecord) => void;
};

export const AccountRecordSeparator = memo(function AccountRecordSeparator({
  color,
}: {
  color: string;
}) {
  return (
    <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: color, marginHorizontal: 20 }} />
  );
});

export const AccountRecordRow = memo(function AccountRecordRow({
  item,
  accountName,
  colors,
  styles,
  onPress,
}: Props) {
  const isIncome = item.isIncome;
  const amount = item.displayAmount;

  let targetAccountText = '';
  const rawCategory = item['分類'] || item['主類別'];
  if (rawCategory === '轉帳') {
    targetAccountText = isIncome
      ? `${item['付款(轉出)']} >> ${accountName} `
      : `${accountName} >> ${item['收款(轉入)']} `;
  } else {
    targetAccountText = accountName;
  }

  const category = item['分類'] || item['主類別'] || '';
  const subCategory = item['子分類'] || item['子類別'] ? ` - ${item['子分類'] || item['子類別']} ` : '';
  const categoryDisplay = `${category}${subCategory} `;
  const note = item['商家'] || item['備註'] ? ` ${item['商家'] || item['備註']} ` : '';
  const dateStr = item['日期'] ? zeroPadDate(item['日期'].toString()) : '';
  const formattedDateObj = parseFormattedDate(item['日期']?.toString() || '');
  const outDateStr = formattedDateObj
    ? `${formattedDateObj.getFullYear()} -${String(formattedDateObj.getMonth() + 1).padStart(2, '0')} -${String(formattedDateObj.getDate()).padStart(2, '0')} `
    : dateStr;
  const projectStr = item['專案'] ? ` "${item['專案']}"` : '';

  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={`${categoryDisplay}，金額 ${formatNumber(amount)}`}
    >
      <View style={styles.recordRow}>
        <View style={[styles.iconContainer, { backgroundColor: isIncome ? colors.greenLight : colors.yellowLight }]}>
          <Ionicons name={isIncome ? 'arrow-down' : 'arrow-up'} size={18} color={isIncome ? colors.green : colors.red} />
        </View>
        <View style={styles.recordMain}>
          <Text style={styles.recordTitle} numberOfLines={1}>{categoryDisplay}</Text>
          <Text style={styles.recordDate} numberOfLines={1}>{outDateStr}{projectStr}{note}</Text>
        </View>
        <View style={styles.recordRight}>
          <View style={styles.amountBalanceRow}>
            <Text style={[styles.recordAmount, { color: isIncome ? colors.green : colors.red }]} selectable>
              {isIncome ? 'TW$ ' : 'TW$ -'}{formatNumber(amount)}
            </Text>
            <Text style={styles.recordBalance}> » {formatNumber(item.runningBalance)}</Text>
          </View>
          {targetAccountText ? (
            <Text style={[styles.recordTarget, { color: colors.textSecondary }]} numberOfLines={1}>
              {targetAccountText}
            </Text>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});
