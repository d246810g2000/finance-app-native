/**
 * 數字／金額格式化。
 *
 * `Intl.NumberFormat` 的建立成本很高（每次都要解析 locale 資料），
 * 而 `Number#toLocaleString()` 每次呼叫都會在內部建立一個新的 formatter。
 * 列表列與 memo 元件會頻繁重繪，因此把 formatter 提升到 module scope 重用。
 *
 * 注意：Hermes 內建 Intl，不需要 polyfill。
 */

const integerFormatter = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 0 });
const amountFormatter = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 2 });
const decimalFormatter = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 3 });

/** 四捨五入到整數並加千分位：1234567.4 → "1,234,567" */
export function formatInteger(value: number): string {
    if (!Number.isFinite(value)) return '—';
    return integerFormatter.format(Math.round(value));
}

/** 加千分位、保留最多兩位小數（等同金額顯示習慣）：1234.5 → "1,234.5" */
export function formatNumber(value: number): string {
    if (!Number.isFinite(value)) return '—';
    return amountFormatter.format(value);
}

/** 加千分位、保留最多三位小數（股數／匯率等非金額數值） */
export function formatDecimal(value: number): string {
    if (!Number.isFinite(value)) return '—';
    return decimalFormatter.format(value);
}

/** 1234 → "$1,234"；負數 → "-$1,234" */
export function formatMoney(value: number): string {
    const sign = value < 0 ? '-' : '';
    return `${sign}$${formatInteger(Math.abs(value))}`;
}

/** 1234 → "+$1,234"（方向明確的損益顯示）；0 不帶正負號 */
export function formatSignedMoney(value: number): string {
    if (value === 0) return '$0';
    return `${value > 0 ? '+' : '-'}$${formatInteger(Math.abs(value))}`;
}

/** 0.1234 → "12.3%" */
export function formatPercent(ratio: number, digits = 1): string {
    if (!Number.isFinite(ratio)) return '—';
    return `${(ratio * 100).toFixed(digits)}%`;
}

/** 圖表軸標籤用：1234 → "1.2k"、1,234,567 → "1.2M" */
export function formatCompactAmount(value: number): string {
    if (!Number.isFinite(value)) return '—';
    if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)}k`;
    return String(Math.round(value));
}

/** "2024-03" → "24.03"（圖表軸標籤） */
export function formatYearMonthShort(monthKey: string): string {
    if (monthKey.length < 7) return monthKey;
    return `${monthKey.slice(2, 4)}.${monthKey.slice(5, 7)}`;
}
