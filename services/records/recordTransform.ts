import type { RawRecord, TransformedRecord } from '../../types';
import { convertAmountToTwd } from '../core/parsing';
import { extractMerchantName, normalizeNoteLines } from '../merchant/merchantParse';
import { zeroPadDate } from '../../utils/dateUtils';

export const formatProductDetailLine = (line: string): string => {
  const regex = /(.*?)(?:\[NT\$(\d+\.?\d*)\])?\s*x\s*(\d+\.?\d*)/;
  const match = line.match(regex);
  if (match) {
    const itemName = match[1].trim();
    const price = parseFloat(match[2]) || 0;
    const quantity = parseFloat(match[3]) || 0;
    const total = Math.round(price * quantity);
    return `${itemName} ($${Math.round(price)}) ✕ ${quantity} ＝ $${total}`;
  }
  return line.trim();
};

export const transformRecord = (record: RawRecord): TransformedRecord[] | TransformedRecord | null => {
  if (record['分類'] === 'SYSTEM') return null;

  const amount = Math.round(convertAmountToTwd(record['金額'], record['幣別']));
  const incomeAccountName = record['收款(轉入)'] || '';
  const expenseAccountName = record['付款(轉出)'] || '';
  const originalDate = record['日期'] || '';
  const originalTimeStr = record['時間'] || '';
  const formattedTime = originalTimeStr.length >= 4 ? `${originalTimeStr.substring(0, 2)}:${originalTimeStr.substring(2, 4)}` : '09:00';
  const originalNotes = record['備註'];

  // Use the shared extraction logic
  const finalMerchant = extractMerchantName(record);

  let productDetailsRawLines: string[] = [];
  let otherNotesLines: string[] = [];

  const invoicePatternDetected = originalNotes && (originalNotes.includes('發票號碼:') || originalNotes.includes('發票號碼：'));
  if (invoicePatternDetected) {
    const noteLines = normalizeNoteLines(originalNotes);
    let parsingProductDetails = false;
    noteLines.forEach(line => {
      if (line.startsWith('商家:') || line.startsWith('商家：')) {
        parsingProductDetails = true;
      } else if (parsingProductDetails && !line.startsWith('發票號碼:') && !line.startsWith('發票號碼：')) {
        productDetailsRawLines.push(line);
      } else if (!line.startsWith('發票號碼:') && !line.startsWith('發票號碼：')) {
        otherNotesLines.push(line);
      }
    });
  } else if (originalNotes) {
    otherNotesLines.push(...normalizeNoteLines(originalNotes));
  }

  const formattedProductDetails = productDetailsRawLines.map(item => `◎ ${formatProductDetailLine(item)}`).join(' ');
  let finalDescriptionContent = otherNotesLines.filter(Boolean).join('\n').trim();
  if (formattedProductDetails) {
    finalDescriptionContent = finalDescriptionContent ? `${finalDescriptionContent}\n${formattedProductDetails}` : formattedProductDetails;
  }

  const formattedDate = zeroPadDate(originalDate);
  let recordType: TransformedRecord['記錄類型'] = '未知';
  if (incomeAccountName && !expenseAccountName) recordType = '收入';
  else if (expenseAccountName && !incomeAccountName) recordType = '支出';
  else if (incomeAccountName && expenseAccountName) recordType = '轉帳';

  const baseExportRecord: Omit<TransformedRecord, '帳戶' | '記錄類型' | '金額'> = {
    id: record.id,
    '幣種': 'TWD', '主類別': record['分類'] || record['主類別'] || '', '子類別': record['子分類'] || '',
    '手續費': 0, '折扣': 0, '名稱': '', '商家': finalMerchant ? finalMerchant.substring(0, 48) : '',
    '日期': formattedDate, '時間': formattedTime, '專案': record['專案'] || '', '描述': finalDescriptionContent,
    '標籤': '', '對象': '',
  };

  if (recordType === '收入' && incomeAccountName) return { ...baseExportRecord, '帳戶': incomeAccountName, '記錄類型': '收入', '金額': Math.abs(amount) };
  if (recordType === '支出' && expenseAccountName) return { ...baseExportRecord, '帳戶': expenseAccountName, '記錄類型': '支出', '金額': -Math.abs(amount) };
  if (recordType === '轉帳' && incomeAccountName && expenseAccountName) {
    return [
      { ...baseExportRecord, id: `${record.id}-out`, '帳戶': expenseAccountName, '記錄類型': '轉出', '主類別': '轉帳', '子類別': '轉帳', '金額': -Math.abs(amount) },
      { ...baseExportRecord, id: `${record.id}-in`, '帳戶': incomeAccountName, '記錄類型': '轉入', '主類別': '轉帳', '子類別': '轉帳', '金額': Math.abs(amount) },
    ];
  }
  return null;
};

export const transformRecordsForExport = (rawRecords: RawRecord[]): TransformedRecord[] => {
  return rawRecords.flatMap(record => {
    const transformed = transformRecord(record);
    return transformed ? (Array.isArray(transformed) ? transformed : [transformed]) : [];
  });
};
