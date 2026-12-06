/**
 * 資料品質中心：統合 dataQuality + recordAudit，套用複核 prefs。
 */
import type { RawRecord } from '../../types';
import { auditRecords } from '../records/recordAuditService';
import type { RecordAuditFinding } from '../records/recordAuditTypes';
import {
  buildDataQualityReport,
  groupUntaggedRecords,
  type DataQualityOptions,
  type DataQualityReport,
} from './dataQualityService';
import type { DataQualityPrefs, DataQualityReviewStatus } from './dataQualityPrefsService';

export type DataQualityItemKind =
  | 'duplicate_group'
  | 'untagged_bucket'
  | 'audit_finding'
  | 'info_hint';

export type DataQualityCenterItem = {
  id: string;
  kind: DataQualityItemKind;
  /** review＝需處理；info＝提示 */
  lane: 'review' | 'info';
  title: string;
  detail: string;
  count: number;
  status: DataQualityReviewStatus;
  recordIds: string[];
  records: RawRecord[];
  audit?: RecordAuditFinding;
};

export type DataQualityCenterReport = {
  base: DataQualityReport;
  items: DataQualityCenterItem[];
  openReviewCount: number;
  reviewedCount: number;
  ignoredCount: number;
  infoCount: number;
};

function recordIdsOf(records: RawRecord[]): string[] {
  return records
    .map((row) => String(row.id || row.uid || '').trim())
    .filter(Boolean);
}

function statusOf(prefs: DataQualityPrefs, id: string): DataQualityReviewStatus {
  return prefs.byId[id]?.status ?? 'open';
}

export function buildDataQualityCenter(
  records: RawRecord[],
  options: DataQualityOptions & {
    prefs?: DataQualityPrefs;
    auditLimit?: number;
  } = {},
): DataQualityCenterReport {
  const prefs = options.prefs ?? { byId: {} };
  const base = buildDataQualityReport(records, options);
  const items: DataQualityCenterItem[] = [];

  for (const group of base.duplicateGroups) {
    const id = `dup:${group.key}`;
    items.push({
      id,
      kind: 'duplicate_group',
      lane: 'review',
      title: '疑似重複記帳',
      detail: `${group.dateKey} · $${Math.round(group.amountTwd).toLocaleString()} · ${group.category}${group.subcategory ? `／${group.subcategory}` : ''} · ${group.account || '—'}`,
      count: group.records.length,
      status: statusOf(prefs, id),
      recordIds: recordIdsOf(group.records),
      records: group.records,
    });
  }

  const untaggedGroups = groupUntaggedRecords(records, options);
  for (const group of untaggedGroups) {
    const id = `untagged:${group.label}`;
    items.push({
      id,
      kind: 'untagged_bucket',
      lane: 'review',
      title: `未標專案：${group.label}`,
      detail: `${group.count} 筆 · $${Math.round(group.amountTwd).toLocaleString()}`,
      count: group.count,
      status: statusOf(prefs, id),
      recordIds: recordIdsOf(group.records),
      records: group.records,
    });
  }

  const audit = auditRecords(records, { limit: options.auditLimit ?? 80 });
  for (const finding of audit.findings) {
    if (finding.severity !== 'high' && finding.severity !== 'medium') continue;
    const id = `audit:${finding.id}`;
    const raw = records.find((row) => String(row.id || row.uid || '') === finding.recordId);
    items.push({
      id,
      kind: 'audit_finding',
      lane: 'review',
      title: finding.reason || finding.kind,
      detail: `${finding.date} · $${Math.round(Math.abs(finding.amount)).toLocaleString()} · ${finding.category}${finding.sub ? `／${finding.sub}` : ''}${finding.suggestProject ? ` → 建議「${finding.suggestProject}」` : ''}`,
      count: 1,
      status: statusOf(prefs, id),
      recordIds: finding.recordId ? [finding.recordId] : [],
      records: raw ? [raw] : [],
      audit: finding,
    });
  }

  const infoHints: Array<{ id: string; title: string; count: number; detail: string }> = [];
  if (base.futureDatedCount > 0) {
    infoHints.push({
      id: 'info:future-dated',
      title: '未來日期交易',
      count: base.futureDatedCount,
      detail: '可能是預記或日期填錯，請回 AndroMoney 確認',
    });
  }
  if (base.foreignCurrencyCount > 0) {
    infoHints.push({
      id: 'info:foreign-currency',
      title: '非 TWD 幣別',
      count: base.foreignCurrencyCount,
      detail: '以提示為主；未知匯率不會當 1:1 灌進加總',
    });
  }
  if (base.missingTimeCount > 0) {
    infoHints.push({
      id: 'info:missing-time',
      title: '缺少交易時間',
      count: base.missingTimeCount,
      detail: '資訊提示，不一定是錯誤',
    });
  }
  if (base.emptyMerchantFieldCount > 0) {
    infoHints.push({
      id: 'info:empty-merchant',
      title: '商家欄空白',
      count: base.emptyMerchantFieldCount,
      detail: '多數可從備註抽取；僅作資訊提示',
    });
  }
  for (const hint of infoHints) {
    items.push({
      id: hint.id,
      kind: 'info_hint',
      lane: 'info',
      title: hint.title,
      detail: hint.detail,
      count: hint.count,
      status: statusOf(prefs, hint.id),
      recordIds: [],
      records: [],
    });
  }

  let openReviewCount = 0;
  let reviewedCount = 0;
  let ignoredCount = 0;
  let infoCount = 0;
  for (const item of items) {
    if (item.lane === 'info') {
      infoCount += 1;
      continue;
    }
    if (item.status === 'open') openReviewCount += 1;
    else if (item.status === 'reviewed') reviewedCount += 1;
    else ignoredCount += 1;
  }

  // 擴充 base.issueCount：需複核且仍 open（含稽核）
  const enrichedBase: DataQualityReport = {
    ...base,
    issueCount: openReviewCount,
  };

  return {
    base: enrichedBase,
    items,
    openReviewCount,
    reviewedCount,
    ignoredCount,
    infoCount,
  };
}

export function filterCenterItems(
  items: DataQualityCenterItem[],
  options?: { lane?: 'review' | 'info'; status?: DataQualityReviewStatus | 'all' },
): DataQualityCenterItem[] {
  const lane = options?.lane;
  const status = options?.status ?? 'open';
  return items.filter((item) => {
    if (lane && item.lane !== lane) return false;
    if (status === 'all') return true;
    return item.status === status;
  });
}
