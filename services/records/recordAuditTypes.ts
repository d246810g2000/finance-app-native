/** 記帳稽核 finding／summary 型別。 */

export type AuditSeverity = 'high' | 'medium' | 'low' | 'info';
export type AuditKind =
  | 'wrong_project'
  | 'suspicious_category'
  | 'empty_note'
  | 'unclear_note'
  | 'category_mismatch'
  | 'transfer_with_project'
  | 'empty_project'
  | 'daifu_unpaired'
  | 'info';

export type RecordAuditFinding = {
  id: string;
  severity: AuditSeverity;
  kind: AuditKind;
  recordId: string;
  date: string;
  amount: number;
  category: string;
  sub: string;
  project: string;
  pay: string;
  recv: string;
  merchant: string;
  notes: string;
  suggestProject: string | null;
  suggestCategory: string | null;
  suggestSub: string | null;
  reason: string;
  /** 改此欄是否影響帳戶餘額 */
  affectsBalance: boolean;
};

export type RecordAuditSummary = {
  totalRecords: number;
  findings: RecordAuditFinding[];
  byKind: Record<string, number>;
  bySeverity: Record<AuditSeverity, number>;
  hints: string[];
};

export type RecordAuditOptions = {
  /** YYYYMMDD，預設不過濾 */
  fromYmd?: string;
  /** 最多回傳筆數（依 severity 排序後截斷） */
  limit?: number;
};

