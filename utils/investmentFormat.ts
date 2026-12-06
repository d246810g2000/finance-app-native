import { formatInteger, formatSignedMoney } from './format';
import type { AppColors } from '../theme';

/**
 * 投資相關畫面（投資分頁、持股表、明細面板）共用的格式化與損益配色。
 * 這裡的規則全 App 一致：金額整數、百分比固定兩位小數、日期 YYYY/MM/DD。
 */

export function formatMoney(value: number, signed = false): string {
    if (signed) return formatSignedMoney(value);
    return `${value < 0 ? '-' : ''}$${formatInteger(Math.abs(value))}`;
}

export function formatPercent(value: number, signed = false): string {
    const sign = signed && value > 0 ? '+' : '';
    return `${sign}${value.toFixed(2)}%`;
}

export function formatDate(value: string): string {
    if (/^\d{8}$/.test(value)) {
        return `${value.slice(0, 4)}/${value.slice(4, 6)}/${value.slice(6)}`;
    }
    return value;
}

export function formatQuotePrice(value?: number): string {
    if (value === undefined) return '—';
    const absolute = Math.abs(value);
    if (absolute >= 1000) return formatInteger(value);
    if (absolute >= 100) return value.toFixed(1);
    if (absolute >= 10) return value.toFixed(2);
    return value.toFixed(3);
}

/** 台股慣例：獲利紅、虧損綠。 */
export function pnlColor(value: number, colors: AppColors): string {
    return value >= 0 ? colors.red : colors.green;
}
