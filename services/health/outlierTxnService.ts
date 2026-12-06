/**
 * 單筆大額異常：同分類歷史中位數 ×3（下限 $1,500），樣本 ≥5。
 * 資本／事件／旅遊專案本月與歷史皆排除、不上榜。
 */
import type { TransformedRecord } from '../../types';
import { shiftMonth } from '../../utils/dateUtils';
import {
  PROJECT_DEFINITIONS,
  isTravelProjectName,
} from '../project/projectDefinitions';
import { classifyCashFlowBucket } from './cashFlowClassification';
import { expenseAbs, isExpense, recordDate } from './financialHealthHelpers';
import type { HealthInsight } from './financialHealthTypes';
import { monthAnalysisWindow } from './monthProgress';

const CAPITAL_EVENT = new Set(
  PROJECT_DEFINITIONS.filter((d) => d.owner === 'capital' || d.owner === 'event').map((d) => d.name),
);

export function isExcludedOutlierProject(project: string): boolean {
  const name = (project || '').trim();
  if (!name) return false;
  if (isTravelProjectName(name)) return true;
  return CAPITAL_EVENT.has(name);
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function inRange(d: Date, start: Date, end: Date): boolean {
  const t = d.getTime();
  return t >= start.getTime() && t <= end.getTime();
}

export function detectOutlierTransactions(
  rows: TransformedRecord[],
  targetMonth: Date,
  asOf: Date,
  options?: { scopeTag?: string; comparisonLabel?: string },
): HealthInsight[] {
  const analysis = monthAnalysisWindow(targetMonth, asOf);
  if (!analysis) return [];
  const { start, end } = analysis;
  const historyStart = shiftMonth(targetMonth, -12);
  const historyEnd = new Date(start.getTime() - 1);
  const scopeTag = options?.scopeTag ?? '全部';
  const comparisonLabel = options?.comparisonLabel ?? '截至今日';

  const historyByCat = new Map<string, number[]>();
  for (const row of rows) {
    if (!isExpense(row)) continue;
    if (isExcludedOutlierProject(row['專案'] || '')) continue;
    if (classifyCashFlowBucket(row['記錄類型'], row['主類別'] || '', row['子類別'] || '') !== 'living') {
      continue;
    }
    const d = recordDate(row);
    if (isNaN(d.getTime()) || !inRange(d, historyStart, historyEnd)) continue;
    const cat = row['主類別'] || '其他';
    const list = historyByCat.get(cat) ?? [];
    list.push(expenseAbs(row));
    historyByCat.set(cat, list);
  }

  const insights: HealthInsight[] = [];
  for (const row of rows) {
    if (!isExpense(row)) continue;
    if (isExcludedOutlierProject(row['專案'] || '')) continue;
    if (classifyCashFlowBucket(row['記錄類型'], row['主類別'] || '', row['子類別'] || '') !== 'living') {
      continue;
    }
    const d = recordDate(row);
    if (isNaN(d.getTime()) || !inRange(d, start, end)) continue;
    const cat = row['主類別'] || '其他';
    const history = historyByCat.get(cat) ?? [];
    if (history.length < 5) continue;
    const med = median(history);
    const threshold = Math.max(med * 3, 1500);
    const amount = expenseAbs(row);
    if (amount < threshold) continue;
    const id = String(row.id || '').trim();
    if (!id) continue;
    const merchant = (row['商家'] || '').trim() || cat;
    insights.push({
      id: `outlier-${id}`,
      kind: 'outlier_txn',
      severity: amount >= threshold * 1.5 ? 'danger' : 'warning',
      title: `${scopeTag}｜單筆大額：${merchant}`,
      detail: `$${amount.toLocaleString()}，高於過去一年「${cat}」常見範圍（中位數 $${Math.round(med).toLocaleString()} ×3／下限 $1,500；${comparisonLabel}）`,
      impactAmount: amount,
      deltaPct: med > 0 ? amount / med - 1 : null,
      comparisonMode: 'same-elapsed',
      comparisonLabel,
      subjectKey: id,
      recordIds: [id],
    });
  }

  return insights.sort((a, b) => (b.impactAmount ?? 0) - (a.impactAmount ?? 0)).slice(0, 5);
}
