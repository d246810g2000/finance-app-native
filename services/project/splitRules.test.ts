import {
  isTravelProjectName,
  projectBenefitSide,
  sanitizeSplitProjects,
} from './projectDefinitions';
import { splitFactor } from '../ledger/incomeScope';

describe('isTravelProjectName', () => {
  test('matches YYMMDD- trip projects only', () => {
    expect(isTravelProjectName('251201-東京')).toBe(true);
    expect(isTravelProjectName(' 260115-大阪 ')).toBe(true);
    expect(isTravelProjectName('共同開銷')).toBe(false);
    expect(isTravelProjectName('2612-東京')).toBe(false);
    expect(isTravelProjectName(undefined)).toBe(false);
    expect(isTravelProjectName('')).toBe(false);
  });
});

describe('sanitizeSplitProjects', () => {
  test('drops travel projects, blanks and duplicates', () => {
    expect(
      sanitizeSplitProjects([
        '共同開銷',
        '251201-東京',
        '',
        '  ',
        '共同開銷',
        '住家支出',
      ]),
    ).toEqual(['共同開銷', '住家支出']);
  });

  test('handles undefined and a legacy config that already split travel', () => {
    expect(sanitizeSplitProjects(undefined)).toEqual([]);
    expect(sanitizeSplitProjects(['251201-東京'])).toEqual([]);
  });
});

describe('splitFactor', () => {
  test('travel stays at full amount even if a legacy config lists it', () => {
    expect(splitFactor('251201-東京', ['251201-東京'])).toBe(1);
    expect(splitFactor('251201-東京', ['共同開銷', '251201-東京'])).toBe(1);
  });

  test('split projects take the configured half share', () => {
    expect(splitFactor('共同開銷', ['共同開銷'])).toBe(0.5);
    expect(splitFactor('住家支出', [])).toBe(1);
  });

  test('投資股票 halves only when the money lands in a shared account', () => {
    expect(splitFactor('投資股票', [], '共享股票帳戶')).toBe(0.5);
    expect(splitFactor('投資股票', [], '玉山 Unicard')).toBe(1);
  });

  test('empty project is never split', () => {
    expect(splitFactor('', [''])).toBe(1);
  });
});

describe('projectBenefitSide', () => {
  test('travel is shared-benefit, personal projects stay personal', () => {
    expect(projectBenefitSide('251201-東京')).toBe('shared');
    expect(projectBenefitSide('共同開銷')).toBe('shared');
    expect(projectBenefitSide('正常開銷')).toBe('personal');
    expect(projectBenefitSide('')).toBeNull();
  });
});
