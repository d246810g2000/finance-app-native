import { performance } from 'perf_hooks';
import { buildRecordIndex } from '../services/core/recordIndex';
import { applyReconciliationPatches } from '../services/core/reconciliationState';
import { calculateBudgetStatusForMonths } from '../services/budget/budgetService';
import { buildWidgetPayload } from '../services/platform/widgetService';
import { syncSnapshotByUid, hasSnapshotLedgerChanges } from '../services/records/csvImportService';
import { generateSyntheticRecords } from '../services/records/syntheticRecords';
import type { BudgetGlobalConfig, BudgetRule, RawRecord } from '../types';

/**
 * 可選完整基準：`RUN_PERF_BENCHMARK=1 npm run benchmark:data`
 * 預設 skip；使用合成資料，不依賴私人 AndroMoney.csv。
 * CI 日常基準見 `services/records/syntheticPerformance.test.ts`（1K／10K）。
 */
const run = process.env.RUN_PERF_BENCHMARK === '1' ? it : it.skip;

run('benchmarks synthetic 25k import/index/budget/widget', () => {
  const genStart = performance.now();
  const records = generateSyntheticRecords(25_000);
  const indexStart = performance.now();
  const index = buildRecordIndex(records);
  const targetMonths = Array.from({ length: 25 }, (_, offset) => new Date(2025, offset - 12, 1));
  const config: BudgetGlobalConfig = {
    includedProjects: ['正常開銷', '共同開銷', '住家支出'],
    splitProjects: ['共同開銷'],
    projectGroups: { 住家支出: 'fixed' },
  };
  const budgets: BudgetRule[] = [{ id: 'benchmark', category: '餐飲食品', monthlyLimit: 10000 }];
  const budgetStart = performance.now();
  calculateBudgetStatusForMonths(records, budgets, targetMonths, config, index);
  const budgetEnd = performance.now();
  const widgetStart = performance.now();
  buildWidgetPayload(records, budgets, config, new Date(2025, 8, 11), 12);
  const syncStart = performance.now();
  const first = syncSnapshotByUid([], records);
  const firstDone = performance.now();
  const second = syncSnapshotByUid(first.records, records);
  const end = performance.now();

  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    records: records.length,
    generateMs: +(indexStart - genStart).toFixed(2),
    indexMs: +(budgetStart - indexStart).toFixed(2),
    budget25MonthsMs: +(budgetEnd - budgetStart).toFixed(2),
    widget25MonthsMs: +(syncStart - widgetStart).toFixed(2),
    snapshotFirstMs: +(firstDone - syncStart).toFixed(2),
    snapshotIdenticalMs: +(end - firstDone).toFixed(2),
    identicalSnapshotNoop: !hasSnapshotLedgerChanges(second),
    totalMs: +(end - genStart).toFixed(2),
  }));

  expect(records.length).toBe(25_000);
  expect(hasSnapshotLedgerChanges(second)).toBe(false);

  const patchStart = performance.now();
  const sample = records.slice(0, 500) as RawRecord[];
  const patched = applyReconciliationPatches(
    sample,
    sample.map((row) => ({
      id: String(row.id),
      patch: { isReconciled: true },
    })),
  );
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    reconcilePatchRows: patched.records.length,
    reconcilePatchMs: +(performance.now() - patchStart).toFixed(2),
  }));
  expect(patched.changed).toBe(true);
});
