import {
    formatInteger,
    formatMoney as formatPlainMoney,
    formatSignedMoney,
} from '../../utils/format';
import type { AppColors } from '../../theme';
import type { PortfolioPeriodReturn } from '../../services/investment/investmentReturnService';

/**
 * 投資相關畫面（投資分頁、持股表、明細面板）共用的格式化與損益配色。
 * 這裡的規則全 App 一致：金額整數、百分比固定兩位小數、日期 YYYY/MM/DD。
 * `formatMoney` 是 utils/format 的薄包裝：`signed` 為 true 時顯示 +／-。
 */

export function formatMoney(value: number, signed = false): string {
    return signed ? formatSignedMoney(value) : formatPlainMoney(value);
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

export function formatSyncLabel(syncedAt: string | number): string {
    const date = new Date(syncedAt);
    if (Number.isNaN(date.getTime())) return '尚未同步';
    const yy = String(date.getFullYear()).slice(-2);
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${yy}/${mm}/${dd} ${hh}:${min}`;
}

export function formatShortDateRange(start: Date, end: Date): string {
    const fmt = (date: Date) => date.toLocaleDateString('zh-TW', {
        year: '2-digit',
        month: '2-digit',
        day: '2-digit',
    });
    return `${fmt(start)} – ${fmt(end)}`;
}

/**
 * Explains why a period return is an estimate, e.g. `缺 2 檔收盤價、1 筆配對未完成`.
 * Returns null when the period had complete quotes and no in-period FIFO issues.
 */
export function describePeriodReturnEstimate(
    value: Pick<
        PortfolioPeriodReturn,
        'estimateReasons' | 'unpricedStartCount' | 'unpricedEndCount' | 'qualityIssueCount'
    >,
): string | null {
    if (value.estimateReasons.length === 0) return null;
    const parts: string[] = [];
    const unpriced = Math.max(value.unpricedStartCount, value.unpricedEndCount);
    if (unpriced > 0) parts.push(`缺 ${unpriced} 檔收盤價`);
    if (value.qualityIssueCount > 0) parts.push(`${value.qualityIssueCount} 筆配對未完成`);
    return parts.join('、') || null;
}
