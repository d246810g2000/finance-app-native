import { useCallback, useMemo, useState } from 'react';

/**
 * `SortChips` 的排序狀態：統一存成 `${key}_${direction}`。
 * travel / project / merchant / budget 分頁的切換行為完全相同。
 */
export function useSortKey<T extends string>(initialKey: T) {
    const [sortKey, setSortKey] = useState<T>(initialKey);

    const handleSortChange = useCallback(
        (key: string, direction: 'asc' | 'desc') => {
            setSortKey(`${key}_${direction}` as T);
        },
        [],
    );

    const { activeKey, direction } = useMemo(() => ({
        activeKey: sortKey.replace(/_(asc|desc)$/, ''),
        direction: sortKey.endsWith('_asc') ? 'asc' as const : 'desc' as const,
    }), [sortKey]);

    return { sortKey, activeKey, direction, handleSortChange };
}
