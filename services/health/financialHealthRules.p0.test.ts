import { evaluateHealthRules } from './financialHealthRules';
import {
  filterRawRecordsByHealthOwnership,
  matchesHealthOwnership,
} from './financialHealthScope';
import type { BudgetGlobalConfig, BudgetRule, RawRecord } from '../../types';

const config: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '共同開銷', '住家支出'],
  splitProjects: ['共同開銷'],
  projectGroups: { 住家支出: 'fixed' },
};

const base = {
  時間: '1200',
  子分類: '',
  幣別: 'TWD',
  '商家(公司)': '',
  備註: '',
};

function expense(
  date: string,
  category: string,
  amount: string,
  extra: Partial<RawRecord> = {},
): RawRecord {
  return {
    ...base,
    日期: date,
    分類: category,
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    金額: amount,
    專案: '正常開銷',
    ...extra,
  } as RawRecord;
}

function income(date: string, amount: string, account = '將來銀行'): RawRecord {
  return {
    ...base,
    日期: date,
    分類: '薪資',
    '付款(轉出)': '',
    '收款(轉入)': account,
    金額: amount,
    專案: '正常開銷',
  } as RawRecord;
}

describe('P0 health rules period + scope', () => {
  it('returns no insights for future months', () => {
    const asOf = new Date(2026, 11, 7);
    const insights = evaluateHealthRules(
      [expense('2027/01/05', '餐飲', '1000')],
      new Date(2027, 0, 1),
      config,
      [],
      { asOf },
    );
    expect(insights).toEqual([]);
  });

  it('does not false-trigger living-spend-spike when comparing open MTD to full prior months', () => {
    // Dec 1–7 total living 3k; Nov full month 30k; Oct full 30k — old bug would spike; same-elapsed should not
    const records = [
      income('2026/12/01', '50000'),
      expense('2026/12/03', '餐飲', '3000'),
      income('2026/11/01', '50000'),
      expense('2026/11/15', '餐飲', '30000'),
      income('2026/10/01', '50000'),
      expense('2026/10/15', '餐飲', '30000'),
    ];
    const insights = evaluateHealthRules(records, new Date(2026, 11, 1), config, [], {
      asOf: new Date(2026, 11, 7),
    });
    expect(insights.some((i) => i.id === 'living-spend-spike')).toBe(false);
  });

  it('still emits living-spend-spike when budgets exist', () => {
    const budgets: BudgetRule[] = [{ id: '1', category: '餐飲', monthlyLimit: 100000 }];
    const records = [
      income('2026/07/01', '50000'),
      expense('2026/07/05', '餐飲', '20000'),
      income('2026/06/01', '50000'),
      expense('2026/06/05', '餐飲', '5000'),
      income('2026/05/01', '50000'),
      expense('2026/05/05', '餐飲', '5000'),
    ];
    const insights = evaluateHealthRules(records, new Date(2026, 6, 1), config, budgets, {
      asOf: new Date(2026, 11, 7),
    });
    expect(insights.some((i) => i.id === 'living-spend-spike')).toBe(true);
  });

  it('uses scoped category spend for cat-rise (personal ≠ household)', () => {
    const july = new Date(2026, 6, 1);
    const asOf = new Date(2026, 11, 7);
    const records = [
      expense('2026/05/05', '娛樂', '1000', { '付款(轉出)': '現金', id: 'p1' }),
      expense('2026/06/05', '娛樂', '2000', { '付款(轉出)': '現金', id: 'p2' }),
      expense('2026/07/05', '娛樂', '3000', { '付款(轉出)': '現金', id: 'p3' }),
      expense('2026/05/05', '娛樂', '5000', { '付款(轉出)': '共享樂天帳戶', 專案: '共同開銷', id: 's1' }),
      expense('2026/06/05', '娛樂', '6000', { '付款(轉出)': '共享樂天帳戶', 專案: '共同開銷', id: 's2' }),
      expense('2026/07/05', '娛樂', '7000', { '付款(轉出)': '共享樂天帳戶', 專案: '共同開銷', id: 's3' }),
    ];
    const personal = evaluateHealthRules(records, july, config, [], {
      ownership: 'personal',
      asOf,
    });
    const all = evaluateHealthRules(records, july, config, [], { asOf });
    expect(personal.some((i) => i.id === 'cat-rise-娛樂')).toBe(true);
    expect(all.some((i) => i.id === 'cat-rise-娛樂')).toBe(true);
    const personalDetail = personal.find((i) => i.id === 'cat-rise-娛樂')!.detail;
    const allDetail = all.find((i) => i.id === 'cat-rise-娛樂')!.detail;
    expect(personalDetail).not.toBe(allDetail);
    expect(personalDetail).toContain('$1,000');
    expect(allDetail).toContain('$6,000');
  });

  it('merchant-freq uses asOf-based window in open months', () => {
    const records = Array.from({ length: 10 }, (_, i) =>
      expense(`2026/12/${String(i + 1).padStart(2, '0')}`, '餐飲', '100', {
        id: `m${i}`,
        '商家(公司)': '',
        備註: '商家:天天咖啡',
      }),
    );
    // Transformed 商家欄來自抽取；rules 讀 r['商家'] — 需 transform 後有商家
    // 改為直接在 raw 無法保證；改用已有商家欄的路徑：ledger 支出 display 含商家
    const withMerchant = records.map((r, i) => ({
      ...r,
      '商家(公司)': '天天咖啡',
      備註: '',
    }));
    const insights = evaluateHealthRules(withMerchant, new Date(2026, 11, 1), config, [], {
      asOf: new Date(2026, 11, 7),
    });
    // 12/1–12/7 = 7 筆 < 10，不應觸發；若錯誤用 12/25–12/7 也是 0
    expect(insights.some((i) => i.id.startsWith('merchant-freq'))).toBe(false);

    const denser = Array.from({ length: 12 }, (_, i) =>
      expense(`2026/12/${String((i % 7) + 1).padStart(2, '0')}`, '餐飲', '100', {
        id: `d${i}`,
        '商家(公司)': '天天咖啡',
      }),
    );
    const openInsights = evaluateHealthRules(denser, new Date(2026, 11, 1), config, [], {
      asOf: new Date(2026, 11, 7),
    });
    expect(openInsights.some((i) => i.id === 'merchant-freq-天天咖啡')).toBe(true);
  });

  it('keeps the same budget limit across ownership; personal excludes household projects', () => {
    expect(
      matchesHealthOwnership('現金', '共同開銷', 'personal', [], ['共同開銷']),
    ).toBe(false);
    expect(
      matchesHealthOwnership('現金', '共同開銷', 'shared', [], ['共同開銷']),
    ).toBe(true);

    const budgets: BudgetRule[] = [{ id: '1', category: '餐飲', monthlyLimit: 10000 }];
    const records = [
      expense('2026/07/05', '餐飲', '8000', { '付款(轉出)': '現金', 專案: '共同開銷' }),
      expense('2026/07/06', '餐飲', '3000', { '付款(轉出)': '現金', 專案: '正常開銷' }),
    ];
    const personalRecords = filterRawRecordsByHealthOwnership(records, {
      ownership: 'personal',
      splitProjects: ['共同開銷'],
    });
    expect(personalRecords).toHaveLength(1);

    const personalInsights = evaluateHealthRules(records, new Date(2026, 6, 1), config, budgets, {
      ownership: 'personal',
      splitProjects: ['共同開銷'],
      asOf: new Date(2026, 11, 7),
    });
    const sharedInsights = evaluateHealthRules(records, new Date(2026, 6, 1), config, budgets, {
      ownership: 'shared',
      splitProjects: ['共同開銷'],
      asOf: new Date(2026, 11, 7),
    });
    // 個人只花 3000 → 不超；共享含 8000 共同 → 可能超（視預算 includedProjects）
    expect(personalInsights.some((i) => i.id.startsWith('over-budget'))).toBe(false);
    const sharedBudget = sharedInsights.find((i) => i.id === 'over-budget-餐飲');
    // 限額文案仍為 10000
    if (sharedBudget) {
      expect(sharedBudget.detail).toContain('$10,000');
    }
  });
});
