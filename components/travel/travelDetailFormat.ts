import { formatInteger } from '../../utils/format';
import { TransformedRecord } from '../../types';

export const formatNT = (amount: number) => `NT$${formatInteger(amount)}`;

export const formatDisplayRange = (start: string, end: string) => {
    const toDash = (s: string) => s.replace(/\//g, '-');
    return `${toDash(start)} ~ ${toDash(end)}`;
};

export const getRecordTitle = (r: TransformedRecord): string => {
    if (r['名稱']) return r['名稱'];
    const parts = [r['主類別']];
    if (r['子類別']) parts.push(r['子類別']);
    if (r['商家']) parts.push(`(${r['商家']})`);
    return parts.filter(Boolean).join(' · ') || '未命名';
};

/** 排名用短標籤，避免「主類別 · 子類別 · (主類別-子類別)」重複 */
export const getRankLabel = (r: TransformedRecord): string => {
    if (r['描述']?.trim()) return r['描述'].trim();
    if (r['商家']?.trim()) return r['商家'].trim();
    if (r['子類別']?.trim()) return r['子類別'].trim();
    return r['主類別'] || '未命名';
};

export function buildCategoryBreakdown(records: TransformedRecord[]) {
    const catMap: Record<string, number> = {};
    records.forEach((r) => {
        const cat = r['主類別'] || '其他';
        catMap[cat] = (catMap[cat] || 0) + Math.abs(r['金額']);
    });
    return Object.entries(catMap)
        .map(([category, amount]) => ({ category, amount: Math.round(amount) }))
        .sort((a, b) => b.amount - a.amount);
}