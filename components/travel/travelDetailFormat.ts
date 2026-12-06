import { formatInteger } from '../../utils/format';
import { TransformedRecord } from '../../types';

export { buildCategoryBreakdown } from '../../viewModels/travelDetailViewModel';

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