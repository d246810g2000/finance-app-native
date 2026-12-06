import { buildImportSuccessSummary } from './uploadViewModel';

describe('uploadViewModel', () => {
  it('buildImportSuccessSummary describes snapshot diff', () => {
    const text = buildImportSuccessSummary({
      importedCount: 10,
      skippedSystem: 2,
      unmappedAccounts: ['未知卡'],
      added: 3,
      updated: 5,
      unchanged: 1,
      removed: 1,
    });
    expect(text).toContain('同步 10 筆');
    expect(text).toContain('SYSTEM 2 筆不納入財務分析');
    expect(text).toContain('差分 +3 / ~5 / =1 / -1');
    expect(text).toContain('未對應帳戶 1');
  });
});
