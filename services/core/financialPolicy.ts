/**
 * 財務口徑唯一匯入面（匯率＋分帳）。
 *
 * 實作仍分住 parsing／incomeScope；新碼請由此 import，避免再長旁路。
 * 不要把 expenseAccounting／cashFlowClassification／health 併進此檔。
 */
export {
  convertAmountToTwd,
  describeAmountConversion,
  getExchangeRate,
  isKnownCurrency,
  resolveExchangeRate,
  EXCHANGE_RATES_AS_OF,
  type ExchangeRateResolution,
  type AmountConversion,
} from './parsing';

export { splitFactor, isSharedAccount } from '../ledger/incomeScope';

export { resolveExpenseSplitFactor } from './attribution';
