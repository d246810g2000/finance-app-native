import type { RawRecord } from '../../types';
import { sanitizeRawRecord } from './rawRecord';

export type ReconciliationPatch = { id: string; patch: { isReconciled?: boolean } };

export function applyReconciliationPatches(
  records: RawRecord[],
  updates: ReconciliationPatch[],
): { records: RawRecord[]; changed: boolean; applied: ReconciliationPatch[] } {
  if (!updates.length) {
    return { records, changed: false, applied: [] };
  }

  const patchMap = new Map(updates.map((item) => [item.id, item.patch]));
  let changed = false;
  const applied: ReconciliationPatch[] = [];

  const next = records.map((record) => {
    const id = String(record.id || '');
    const patch = patchMap.get(id);
    if (!patch || !('isReconciled' in patch)) return record;

    const wantTrue = patch.isReconciled === true;
    const isTrue = record.isReconciled === true;
    if (wantTrue === isTrue) return record;

    changed = true;
    applied.push({ id, patch: { isReconciled: wantTrue ? true : undefined } });
    const updated: RawRecord = { ...record, id: record.id };
    if (wantTrue) updated.isReconciled = true;
    else delete updated.isReconciled;
    return sanitizeRawRecord(updated);
  });

  return { records: changed ? next : records, changed, applied };
}
