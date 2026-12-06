import * as fs from 'fs';
import * as path from 'path';
import { performance } from 'perf_hooks';
import { parseCsvData } from '../services/records/csvImportService';
import { buildRecordIndex } from '../services/core/recordIndex';
import { applyReconciliationPatches } from '../services/core/reconciliationState';
import { calculateBudgetStatusForMonths } from '../services/budget/budgetService';
import { buildWidgetPayload } from '../services/platform/widgetService';
import type { BudgetGlobalConfig, BudgetRule, RawRecord } from '../types';

/**
 * 可選完整基準：`RUN_PERF_BENCHMARK=1 npm run test:unit -- __tests__/performanceBenchmark`
 * 預設 skip，避免 CI 依賴本機 CSV 與耗時。
 * 對帳／index 穩定行為見 `services/core/ledgerEpoch.behavior.test.ts`（預設會跑）。
 */
const run = process.env.RUN_PERF_BENCHMARK === '1' ? it : it.skip;

run('benchmarks normalized import and 25-month budget calculation', () => {
  const csv = fs.readFileSync(path.join(__dirname, '..', 'data', 'AndroMoney.csv'), 'utf8');
  const parseStart = performance.now();
  const records = parseCsvData(csv);
  const indexStart = performance.now();
  const index = buildRecordIndex(records);
  const targetMonths = Array.from({ length: 25 }, (_, offset) => new Date(2026, offset - 12, 1));
  const config: BudgetGlobalConfig = { includedProjects: [], splitProjects: [], projectGroups: {} };
  const budgets: BudgetRule[] = [{ id: 'benchmark', category: '餐飲食品', monthlyLimit: 10000 }];
  const budgetStart = performance.now();
  calculateBudgetStatusForMonths(records, budgets, targetMonths, config, index);
  const budgetEnd = performance.now();
  const widgetStart = performance.now();
  buildWidgetPayload(records, budgets, config, new Date(2026, 8, 11), 12);
  const end = performance.now();

  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    records: records.length,
    parseMs: +(indexStart - parseStart).toFixed(2),
    indexMs: +(budgetStart - indexStart).toFixed(2),
    budget25MonthsMs: +(budgetEnd - budgetStart).toFixed(2),
    widget25MonthsMs: +(end - widgetStart).toFixed(2),
  }));
  expect(records.length).toBeGreaterThan(0);

  const patchStart = performance.now();
  const patched = applyReconciliationPatches(
    records.slice(0, Math.min(500, records.length)) as RawRecord[],
    records.slice(0, Math.min(500, records.length)).map((row) => ({
      id: String(row.id),
      patch: { isReconciled: true },
    })),
  );
  const patchMs = performance.now() - patchStart;
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({
    reconcilePatchRows: patched.records.length,
    reconcilePatchMs: +patchMs.toFixed(2),
  }));
  expect(patched.changed).toBe(true);
});
