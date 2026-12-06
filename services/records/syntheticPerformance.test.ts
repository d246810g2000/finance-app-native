import { performance } from 'perf_hooks';
import { buildRecordIndex } from '../core/recordIndex';
import { calculateBudgetStatus } from '../budget/budgetService';
import {
  hasSnapshotLedgerChanges,
  syncSnapshotByUid,
} from './csvImportService';
import { generateSyntheticRecords } from './syntheticRecords';
import type { BudgetGlobalConfig, BudgetRule } from '../../types';

const config: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '共同開銷', '住家支出'],
  splitProjects: ['共同開銷'],
  projectGroups: { 住家支出: 'fixed' },
};
const budgets: BudgetRule[] = [
  { id: '1', category: '餐飲食品', monthlyLimit: 10000 },
];

function measure<T>(label: string, run: () => T): T {
  const start = performance.now();
  const value = run();
  const ms = performance.now() - start;
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ label, ms: +ms.toFixed(2) }));
  return value;
}

describe('synthetic performance (CI-safe)', () => {
  it('1K generate + index + identical snapshot is no-op', () => {
    const records = measure('synthetic.generate.1k', () => generateSyntheticRecords(1000));
    expect(records).toHaveLength(1000);
    const index = measure('synthetic.index.1k', () => buildRecordIndex(records));
    expect(index.normalized.length).toBe(1000);

    const first = measure('synthetic.snapshot.first.1k', () =>
      syncSnapshotByUid([], records),
    );
    expect(first.added).toBe(1000);
    expect(hasSnapshotLedgerChanges(first)).toBe(true);

    const again = measure('synthetic.snapshot.identical.1k', () =>
      syncSnapshotByUid(first.records, records),
    );
    expect(hasSnapshotLedgerChanges(again)).toBe(false);
    expect(again.unchanged).toBe(1000);

    measure('synthetic.budget.1k', () =>
      calculateBudgetStatus(records, budgets, new Date(2024, 5, 1), config, index),
    );
  });

  it('10K index + snapshot diff stays bounded', () => {
    const records = generateSyntheticRecords(10_000);
    const index = measure('synthetic.index.10k', () => buildRecordIndex(records));
    expect(index.sorted.length).toBe(10_000);
    const synced = syncSnapshotByUid([], records);
    const again = measure('synthetic.snapshot.identical.10k', () =>
      syncSnapshotByUid(synced.records, records),
    );
    expect(hasSnapshotLedgerChanges(again)).toBe(false);
  });
});

const heavy = process.env.RUN_PERF_BENCHMARK === '1' ? it : it.skip;

describe('synthetic performance (optional heavy)', () => {
  heavy('50K and 100K index timings', () => {
    for (const size of [50_000, 100_000] as const) {
      const records = measure(`synthetic.generate.${size}`, () =>
        generateSyntheticRecords(size),
      );
      measure(`synthetic.index.${size}`, () => buildRecordIndex(records));
      const synced = syncSnapshotByUid([], records);
      const again = measure(`synthetic.snapshot.identical.${size}`, () =>
        syncSnapshotByUid(synced.records, records),
      );
      expect(hasSnapshotLedgerChanges(again)).toBe(false);
    }
  });
});
