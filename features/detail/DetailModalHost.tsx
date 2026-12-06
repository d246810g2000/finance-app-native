import React from 'react';
import DetailModal from './DetailModal';
import type { DetailModalState } from '../../hooks/useDetailModal';

interface DetailModalHostProps {
    modal: DetailModalState;
    onClose: () => void;
}

/**
 * 搭配 `useDetailModal` 使用：只負責把共用狀態接到 `DetailModal`，
 * 讓各分頁不必重複 visible / title / subtitle / records 的接線。
 */
export default function DetailModalHost({ modal, onClose }: DetailModalHostProps) {
    if (!modal.visible) return null;
    return (
        <DetailModal
            visible
            title={modal.title}
            subtitle={modal.subtitle}
            records={modal.data}
            onClose={onClose}
        />
    );
}
