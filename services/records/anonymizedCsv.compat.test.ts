import * as fs from 'fs';
import * as path from 'path';
import {
  parseCsvData,
  analyzeImport,
  previewSnapshotDiff,
  syncSnapshotByUid,
  hasSnapshotLedgerChanges,
  validateSnapshotRecords,
} from './csvImportService';
import { convertAmountToTwd } from '../core/financialPolicy';
import { calculateBudgetStatus } from '../budget/budgetService';
import { buildRecordIndex } from '../core/recordIndex';
import { computeProjectLifecycles } from '../project/projectLifecycle';
import type { BudgetGlobalConfig, BudgetRule } from '../../types';

const FIXTURE_DIR = path.join(__dirname, '__fixtures__');
const UTF8_PATH = path.join(FIXTURE_DIR, 'androMoney.anonymized.csv');
const BIG5_PATH = path.join(FIXTURE_DIR, 'androMoney.anonymized.big5.csv');

describe('anonymized AndroMoney CSV (CI fixture)', () => {
  it('parses UTF-8 sample with SYSTEM, multiline notes, quotes, and FX', () => {
    const text = fs.readFileSync(UTF8_PATH, 'utf8');
    const rows = parseCsvData(text);
    validateSnapshotRecords(rows);
    expect(rows.length).toBeGreaterThanOrEqual(5);

    const system = rows.find((r) => r['分類'] === 'SYSTEM');
    expect(system).toBeTruthy();

    const multiline = rows.find((r) => r.id === 'ANON-EXP-001');
    expect(String(multiline?.['備註'] ?? '')).toContain('測試店');
    expect(String(multiline?.['備註'] ?? '')).toContain('品項A,含逗號');

    const quoted = rows.find((r) => r.id === 'ANON-EXP-002');
    expect(String(quoted?.['備註'] ?? '')).toContain('引號');

    const jpy = rows.find((r) => r.id === 'ANON-JPY-001');
    expect(jpy?.['幣別']).toBe('JPY');
    expect(convertAmountToTwd(jpy!['金額'], jpy!['幣別'])).toBeGreaterThan(0);

    const report = analyzeImport(rows);
    expect(report.systemSkipped).toBeGreaterThanOrEqual(1);
    expect(report.unknownCurrencies).toEqual([]);
  });

  it('parses Big5 sample via TextDecoder', () => {
    const buf = fs.readFileSync(BIG5_PATH);
    const text = new TextDecoder('big5').decode(buf);
    const rows = parseCsvData(text);
    validateSnapshotRecords(rows);
    expect(rows.find((r) => r.id === 'ANON-EXP-001')).toBeTruthy();
    expect(rows.find((r) => r['分類'] === 'SYSTEM')).toBeTruthy();
  });

  it('snapshot add/update/delete and identical re-import', () => {
    const rows = parseCsvData(fs.readFileSync(UTF8_PATH, 'utf8'));
    const first = syncSnapshotByUid([], rows);
    expect(first.added).toBe(rows.length);

    const patched = rows.map((r) =>
      r.id === 'ANON-EXP-001' ? { ...r, '金額': '999' } : { ...r },
    );
    const withoutHome = patched.filter((r) => r.id !== 'ANON-HOME-001');
    const preview = previewSnapshotDiff(first.records, withoutHome);
    expect(preview.updated).toBe(1);
    expect(preview.removed).toBe(1);

    const applied = syncSnapshotByUid(first.records, withoutHome);
    expect(applied.updated).toBe(1);
    expect(applied.removed).toBe(1);
    expect(applied.records.find((r) => r.id === 'ANON-EXP-001')?.['金額']).toBe('999');
    expect(applied.records.find((r) => r.id === 'ANON-HOME-001')).toBeUndefined();

    const again = previewSnapshotDiff(applied.records, withoutHome);
    expect(hasSnapshotLedgerChanges(again)).toBe(false);
  });

  it('SYSTEM does not affect budget/project on RecordIndex path', () => {
    const rows = parseCsvData(fs.readFileSync(UTF8_PATH, 'utf8'));
    const index = buildRecordIndex(rows);
    const config: BudgetGlobalConfig = {
      includedProjects: ['正常開銷', '住家支出'],
      splitProjects: [],
      projectGroups: { 住家支出: 'fixed' },
    };
    const budgets: BudgetRule[] = [
      { id: '1', category: '餐飲食品', monthlyLimit: 5000 },
    ];
    const july = calculateBudgetStatus(
      rows,
      budgets,
      new Date(2024, 6, 1),
      config,
      index,
    );
    // SYSTEM 0 與 INIT 不應灌進支出；7 月有飲料 50 + 住家 800（固定）
    expect(july.totalDailySpent).toBe(50);
    expect(july.totalFixedSpent).toBe(800);

    const lifecycles = computeProjectLifecycles(rows, false);
    expect(lifecycles.every((l) => l.name !== 'SYSTEM' && l.name !== '')).toBe(true);
  });
});
