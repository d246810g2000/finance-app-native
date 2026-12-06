import { TransformedRecord } from '../../../types';

export type RecordsViewMode = 'day' | 'week' | 'month' | 'year';

export type RecordsListRow =
    | { kind: 'header'; key: string; title: string }
    | { kind: 'record'; key: string; item: TransformedRecord };

export const recordsListRowKeyExtractor = (row: RecordsListRow) => row.key;