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
import { dataQualityFingerprint } from './dataQualityFingerprint';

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
  fingerprint: string;
  /** prefs 曾標記已處理，但資料指紋已變 */
  staleReview?: boolean;
  audit?: RecordAuditFinding;
};

export type DataQualityCenterReport = {
  base: DataQualityReport;
  items: DataQualityCenterItem[];
  openReviewCount: number;
  reviewedCount: number;
  ignoredCount: number;
  infoCount: number;
  auditFindingLimit: number;
  auditFindingShown: number;
  auditFindingTotal: number;
};

function recordIdsOf(records: RawRecord[]): string[] {
  return records
    .map((row) => String(row.id || row.uid || '').trim())
    .filter(Boolean);
}

function resolveStatus(
  prefs: DataQualityPrefs,
  id: string,
  fingerprint: string,
): { status: DataQualityReviewStatus; staleReview: boolean } {
  const pref = prefs.byId[id];
  if (!pref || pref.status === 'open') return { status: 'open', staleReview: false };
  if (!pref.fingerprint || pref.fingerprint !== fingerprint) {
    return { status: 'open', staleReview: true };
  }
  return { status: pref.status, staleReview: false };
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
  const auditLimit = options.auditLimit ?? 80;

  for (const group of base.duplicateGroups) {
    const id = `dup:${group.key}`;
    const recordIds = recordIdsOf(group.records);
    const fingerprint = dataQualityFingerprint(recordIds, {
      count: group.records.length,
      amountTwd: group.amountTwd,
    }, group.records);
    const resolved = resolveStatus(prefs, id, fingerprint);
    items.push({
      id,
      kind: 'duplicate_group',
      lane: 'review',
      title: '疑似重複記帳',
      detail: `${group.dateKey} · $${Math.round(group.amountTwd).toLocaleString()} · ${group.category}${group.subcategory ? `／${group.subcategory}` : ''} · ${group.account || '—'}${resolved.staleReview ? ' · 資料已變動，請再檢查' : ''}`,
      count: group.records.length,
      status: resolved.status,
      recordIds,
      records: group.records,
      fingerprint,
      staleReview: resolved.staleReview,
    });
  }

  const untaggedGroups = groupUntaggedRecords(records, options);
  for (const group of untaggedGroups) {
    const id = `untagged:${group.label}`;
    const recordIds = recordIdsOf(group.records);
    const fingerprint = dataQualityFingerprint(recordIds, {
      count: group.count,
      amountTwd: group.amountTwd,
    }, group.records);
    const resolved = resolveStatus(prefs, id, fingerprint);
    items.push({
      id,
      kind: 'untagged_bucket',
      lane: 'review',
      title: `未標專案：${group.label}`,
      detail: `${group.count} 筆 · $${Math.round(group.amountTwd).toLocaleString()}${resolved.staleReview ? ' · 資料已變動，請再檢查' : ''}`,
      count: group.count,
      status: resolved.status,
      recordIds,
      records: group.records,
      fingerprint,
      staleReview: resolved.staleReview,
    });
  }

  const audit = auditRecords(records, { limit: auditLimit });
  const auditFindingTotal = (audit.bySeverity.high || 0) + (audit.bySeverity.medium || 0);
  let auditFindingShown = 0;
  for (const finding of audit.findings) {
    if (finding.severity !== 'high' && finding.severity !== 'medium') continue;
    auditFindingShown += 1;
    const id = `audit:${finding.id}`;
    const raw = records.find((row) => String(row.id || row.uid || '') === finding.recordId);
    const recordIds = finding.recordId ? [finding.recordId] : [];
    const fingerprint = dataQualityFingerprint(recordIds, undefined, raw ? [raw] : undefined);
    const resolved = resolveStatus(prefs, id, fingerprint);
    items.push({
      id,
      kind: 'audit_finding',
      lane: 'review',
      title: finding.reason || finding.kind,
      detail: `${finding.date} · $${Math.round(Math.abs(finding.amount)).toLocaleString()} · ${finding.category}${finding.sub ? `／${finding.sub}` : ''}${finding.suggestProject ? ` → 建議「${finding.suggestProject}」` : ''}${resolved.staleReview ? ' · 資料已變動，請再檢查' : ''}`,
      count: 1,
      status: resolved.status,
      recordIds,
      records: raw ? [raw] : [],
      fingerprint,
      staleReview: resolved.staleReview,
      audit: finding,
    });
  }

  const infoHints: Array<{ id: string; title: string; count: number; detail: string }> = [];
  if (auditFindingTotal > auditFindingShown) {
    infoHints.push({
      id: 'info:audit-truncated',
      title: '稽核結果已截斷',
      count: auditFindingTotal,
      detail: `目前顯示 ${auditFindingShown}／共 ${auditFindingTotal} 筆（上限 ${auditLimit}）`,
    });
  }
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
    const fingerprint = dataQualityFingerprint([], { count: hint.count });
    const resolved = resolveStatus(prefs, hint.id, fingerprint);
    items.push({
      id: hint.id,
      kind: 'info_hint',
      lane: 'info',
      title: hint.title,
      detail: hint.detail,
      count: hint.count,
      status: resolved.status,
      recordIds: [],
      records: [],
      fingerprint,
      staleReview: resolved.staleReview,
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
    auditFindingLimit: auditLimit,
    auditFindingShown,
    auditFindingTotal,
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
