import { EXCHANGE_RATES, EXCHANGE_RATES_AS_OF } from '../../config/constants';
import { parseFormattedDate } from '../../utils/dateUtils';
import type { RawRecord } from '../../types';

export { EXCHANGE_RATES_AS_OF };

const CURRENCY_SYMBOLS = /[,￥$€£]/g;

export const parseAmount = (value: RawRecord['金額'] | number | null | undefined): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const normalized = String(value ?? '').replace(CURRENCY_SYMBOLS, '').trim();
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

export type ExchangeRateResolution = {
  currency: string;
  rate: number;
  /** false：表內無此幣別；金額加總應排除，不可靜默當 1:1 */
  known: boolean;
};

/**
 * TWD／空白 → 1；已知外幣 → 表內匯率；未知 → known:false（rate 0，排除加總）。
 */
export const resolveExchangeRate = (currency: RawRecord['幣別']): ExchangeRateResolution => {
  const code = String(currency ?? '').trim();
  if (!code || code === 'TWD') {
    return { currency: code || 'TWD', rate: 1, known: true };
  }
  const rate = EXCHANGE_RATES[code];
  if (typeof rate === 'number') {
    return { currency: code, rate, known: true };
  }
  return { currency: code, rate: 0, known: false };
};

/** @deprecated 請優先用 resolveExchangeRate；未知幣別回傳 0（非 1） */
export const getExchangeRate = (currency: RawRecord['幣別']): number =>
  resolveExchangeRate(currency).rate;

export const isKnownCurrency = (currency: RawRecord['幣別']): boolean =>
  resolveExchangeRate(currency).known;

/** 未知幣別回傳 0，避免以 1:1 汙染資產／支出。 */
export const convertAmountToTwd = (
  value: RawRecord['金額'] | number | null | undefined,
  currency: RawRecord['幣別'],
): number => {
  const { rate, known } = resolveExchangeRate(currency);
  if (!known) return 0;
  return parseAmount(value) * rate;
};

export type AmountConversion = {
  original: number;
  currency: string;
  twd: number;
  known: boolean;
  /** 有匯率時說明；未知時提示勿當成 0 元 */
  displayHint: string;
};

/** UI／報告用：未知幣別保留原幣金額並標警告，加總仍排除 */
export function describeAmountConversion(
  value: RawRecord['金額'] | number | null | undefined,
  currency: RawRecord['幣別'],
): AmountConversion {
  const resolved = resolveExchangeRate(currency);
  const original = parseAmount(value);
  if (!resolved.known) {
    return {
      original,
      currency: resolved.currency || '???',
      twd: 0,
      known: false,
      displayHint: `${resolved.currency || '未知幣別'} ${original}（無匯率，未納入台幣加總）`,
    };
  }
  const twd = original * resolved.rate;
  return {
    original,
    currency: resolved.currency,
    twd,
    known: true,
    displayHint:
      resolved.currency === 'TWD'
        ? `TWD ${twd}`
        : `${resolved.currency} ${original} ≈ TWD ${Math.round(twd)}（匯率基準 ${EXCHANGE_RATES_AS_OF}）`,
  };
}

export const normalizeDate = (value: unknown): Date => parseFormattedDate(String(value ?? ''));
export const isValidDate = (value: Date | null | undefined): value is Date =>
  Boolean(value && !Number.isNaN(value.getTime()));

export const getDateKey = (value: Date): string => [
  value.getFullYear(),
  String(value.getMonth() + 1).padStart(2, '0'),
  String(value.getDate()).padStart(2, '0'),
].join('-');

export const getYmdKey = (value: Date): string => getDateKey(value).replaceAll('-', '');

export const startOfDay = (value: Date): Date => new Date(
  value.getFullYear(),
  value.getMonth(),
  value.getDate(),
);

export const endOfDay = (value: Date): Date => new Date(
  value.getFullYear(),
  value.getMonth(),
  value.getDate(),
  23,
  59,
  59,
  999,
);

export const formatTime = (value: RawRecord['時間']): string => {
  const text = String(value ?? '');
  return text.length >= 4 ? `${text.slice(0, 2)}:${text.slice(2, 4)}` : '09:00';
};

export const normalizeNoteLines = (notes: string): string[] => {
  if (!notes) return [];
  return notes
    .replace(/\r\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\s+n\s+/gi, '\n')
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
};
