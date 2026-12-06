/**
 * 相容 facade：請優先 import 專用模組。
 * CSV／合併 → csvImportService；轉換 → recordTransform；聚合 → aggregationService …
 */
export {
  extractMerchantName,
  normalizeNoteLines,
} from './merchantParse';

export {
  ANDRO_MONEY_CSV_HEADERS,
  recordToAndroMoneyRow,
  serializeAndroMoneyCsv,
  shareAndroMoneyCsv,
} from './androMoneyCsvExport';
export type { AndroMoneyCsvHeader, SerializeAndroMoneyCsvOptions } from './androMoneyCsvExport';

export {
  initializeAccountData,
  filterAndSortRecords,
  updateAccountBalancesAndSnapshots,
  generateTrendData,
  processAndAggregateRecords,
} from './aggregationService';

export {
  getCategoryForAccount,
  isSharedAccountName,
  resolveExpenseSplitFactor,
  findUnmappedAccounts,
} from './core/attribution';

export {
  readFileContent,
  parseCsvData,
  analyzeImport,
  upsertRecordsById,
} from './csvImportService';
export type { ImportReport, UpsertResult } from './csvImportService';

export {
  formatProductDetailLine,
  transformRecord,
  transformRecordsForExport,
} from './recordTransform';

export {
  shortenMerchantName,
  aggregateMerchants,
  parseInvoiceProducts,
  aggregateInvoiceProducts,
} from './merchantAggregate';
export type {
  MerchantAggregate,
  InvoiceProduct,
  ProductAggregate,
} from './merchantAggregate';

export {
  listBurdenExpenses,
  summarizePersonalVsSharedBurden,
} from './burdenService';
export type { BurdenSplitSummary, BurdenExpenseLists } from './burdenService';

export { computeProjectLifecycles } from './projectLifecycle';
export type { ProjectLifecycle } from './projectLifecycle';

export { getCategoryAverage, detectExpenseSpikes } from './expenseSpikeService';
