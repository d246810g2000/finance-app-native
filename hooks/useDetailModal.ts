import { useCallback, useState } from 'react';
import type { TransformedRecord } from '../types';

export interface DetailModalState {
    visible: boolean;
    title: string;
    subtitle?: string;
    data: TransformedRecord[];
}

const EMPTY_DETAIL_MODAL: DetailModalState = { visible: false, title: '', data: [] };

/**
 * 「明細彈窗」狀態在首頁、專案、商家等分頁完全一樣，只差開啟時帶入的資料。
 * 統一在這裡管理，避免每個分頁重複同樣的 state 形狀與 setter。
 */
export function useDetailModal() {
    const [detailModal, setDetailModal] = useState<DetailModalState>(EMPTY_DETAIL_MODAL);

    const openDetailModal = useCallback((title: string, data: TransformedRecord[], subtitle?: string) => {
        setDetailModal({ visible: true, title, data, subtitle });
    }, []);

    const closeDetailModal = useCallback(() => {
        setDetailModal((prev) => ({ ...prev, visible: false }));
    }, []);

    return { detailModal, openDetailModal, closeDetailModal };
}
