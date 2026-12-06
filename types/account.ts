/** 信用卡帳戶設定（結帳日；同群組卡片會共用結帳日對帳） */
export interface CreditCardSettings {
  statementDay: number; // 1–28
  /** 相同非空群組名稱的卡片會一起出現在對帳模式，並共用結帳日 */
  statementGroup?: string;
}

export interface CreditCardSettingsMap {
  [accountName: string]: CreditCardSettings;
}

export interface AccountSummary {
  income: number;
  expenditure: number;
  balance: number;
  category?: string;
}

export interface AccountsSummaryMap {
  [accountName: string]: AccountSummary;
}

export interface CustomAccountMapping {
  type: 'personal' | 'shared';
  category: '現金' | '銀行' | '信用卡' | '儲值卡' | '證券戶' | '其他';
}

export interface CustomAccountMappings {
  [accountName: string]: CustomAccountMapping;
}
