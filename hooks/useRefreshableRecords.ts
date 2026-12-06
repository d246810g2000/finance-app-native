import { useCallback, useState } from 'react';
import { useFinanceRecords } from '../context/FinanceContext';

/**
 * 下拉重新整理（重新讀取 SQLite）在記錄、預算分頁共用。
 * 使用 try/finally，確保讀取失敗時 spinner 也會收起。
 */
export function useRefreshableRecords() {
    const { refreshRecords } = useFinanceRecords();
    const [refreshing, setRefreshing] = useState(false);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await refreshRecords();
        } finally {
            setRefreshing(false);
        }
    }, [refreshRecords]);

    return { refreshing, onRefresh };
}
