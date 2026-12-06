import {
    HEALTH_SCORE_WEIGHTS,
    type HealthInsight,
} from '../../../services/health/financialHealthService';

export const SCORE_PARTS = [
    ['生活結餘', 'livingSurplus', HEALTH_SCORE_WEIGHTS.livingSurplus],
    ['支出波動', 'stability', HEALTH_SCORE_WEIGHTS.stability],
    ['預算暴衝', 'spendControl', HEALTH_SCORE_WEIGHTS.spendControl],
    ['住房固定', 'housingBurden', HEALTH_SCORE_WEIGHTS.housingBurden],
    ['投資投入', 'investmentHabit', HEALTH_SCORE_WEIGHTS.investmentHabit],
] as const;

export function pct(value: number | null, digits = 1): string {
    return value === null || Number.isNaN(value) ? '—' : `${value.toFixed(digits)}%`;
}

export function deltaLabel(value: number | null): string {
    if (value === null) return '—';
    if (value === 0) return '±0%';
    const arrow = value > 0 ? '↑' : value < 0 ? '↓' : '−';
    return `${arrow}${Math.abs(value).toFixed(0)}%`;
}

export function monthShort(monthKey: string): string {
    return monthKey.slice(5);
}

export function shortDate(ymd: string): string {
    const parts = ymd.split('/');
    if (parts.length !== 3) return ymd;
    return `${Number(parts[1])}/${Number(parts[2])}`;
}

export const INSIGHT_BADGE: Record<HealthInsight['severity'], string> = {
    danger: '警示',
    warning: '注意',
    info: '提醒',
};

export const RECURRING_PREVIEW = 4;