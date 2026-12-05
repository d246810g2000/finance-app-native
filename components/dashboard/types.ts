/** 首頁（資產總覽）共用的資料形狀。 */

export type AccountViewType = 'all' | 'personal' | 'shared';

export type AccountGroupForRatio = {
    category: string;
    totalBalance: number;
};

export interface AccountInfo {
    name: string;
    balance: number;
    originalCategory: string;
}

export interface AccountSubGroupData {
    name: string;
    accounts: AccountInfo[];
    totalBalance: number;
}

export interface AccountGroupData {
    category: string;
    accounts: AccountInfo[];
    subGroups: AccountSubGroupData[];
    isCollapsed: boolean;
    totalBalance: number;
    percentage: number;
}
