import { resolveImportMode, buildImportSuccessSummary } from './uploadViewModel';

describe('uploadViewModel', () => {
  it('resolveImportMode forces replace when empty', () => {
    expect(resolveImportMode(false, 'merge')).toBe('replace');
    expect(resolveImportMode(true, 'merge')).toBe('merge');
    expect(resolveImportMode(true, 'replace')).toBe('replace');
  });

  it('buildImportSuccessSummary includes merge and unmapped hints', () => {
    const text = buildImportSuccessSummary({
      importedCount: 10,
      skippedSystem: 2,
      unmappedAccounts: ['未知卡'],
      mergeAdded: 3,
      mergeUpdated: 5,
      mergeDeleted: 1,
    });
    expect(text).toContain('匯入 10 筆');
    expect(text).toContain('略過 SYSTEM 2');
    expect(text).toContain('合併 +3 / ~5 / -1');
    expect(text).toContain('未對應帳戶 1');
  });
});
