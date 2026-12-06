/**
 * AndroMoney CSV／SQLite `raw_json` 的來源列。
 * 索引簽名保留是為了容許匯出檔多餘欄；持久化前必須經 `sanitizeRawRecord`。
 * 查詢聚合請優先 `services/core/recordIndex` 的 `NormalizedRecord`。
 */
export interface RawRecord {
  [key: string]: unknown;
  id?: string;
  '日期'?: string;
  '時間'?: string;
  '分類'?: string;
  '主類別'?: string;
  '子分類'?: string;
  '收款(轉入)'?: string;
  '付款(轉出)'?: string;
  '金額'?: string;
  '幣別'?: string;
  '商家(公司)'?: string;
  '專案'?: string;
  '備註'?: string;
  '摘要'?: string;
  /**
   * 僅記憶體內查詢快取（如 `filterAndSortRecords`）。
   * 禁止寫入 SQLite／JSON；讀日期請用 `getRawRecordDate` 或 `RecordIndex`。
   */
  parsedDate?: Date;
  /**
   * @deprecated 舊版本機欄位；讀寫皆由 `sanitizeRawRecord` 剔除。
   */
  postponedToPeriod?: string;
  /** 對帳模式：是否已確認對帳（允許持久化） */
  isReconciled?: boolean;
}

/** 匯出／畫面用的轉換後紀錄 */
export interface TransformedRecord {
  id?: string;
  '帳戶': string;
  '幣種': 'TWD';
  '記錄類型': '收入' | '支出' | '轉帳' | '轉出' | '轉入' | '未知';
  '主類別': string;
  '子類別': string;
  '金額': number;
  '手續費': number;
  '折扣': number;
  '名稱': string;
  '商家': string;
  '日期': string;
  '時間': string;
  '專案': string;
  '描述': string;
  '標籤': string;
  '對象': string;
}
