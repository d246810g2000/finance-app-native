import { computeHealthScore, investmentContribution, sumHousingBurdenInMonth } from './financialHealthScore';
import { evaluateHealthRules } from './financialHealthRules';
import { getIncomeExpenseRows } from './financialHealthScope';
import { HEALTH_SCORE_WEIGHTS } from './financialHealthTypes';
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

describe('R2.1 P0 score + MTD windows', () => {
  it('excludes late-month housing from open-month burden window', () => {
    const rows = getIncomeExpenseRows([
      income('2026/12/01', '50000'),
      expense('2026/12/03', '居住', '5000', { 專案: '住家支出' }),
      expense('2026/12/25', '居住', '40000', { 專案: '住家支出' }),
    ]);
    const asOf = new Date(2026, 11, 7);
    const window = {
      start: new Date(2026, 11, 1),
      end: new Date(2026, 11, 7, 23, 59, 59, 999),
    };
    expect(sumHousingBurdenInMonth(rows, new Date(2026, 11, 1), config)).toBe(45000);
    expect(sumHousingBurdenInMonth(rows, new Date(2026, 11, 1), config, window)).toBe(5000);

    const insights = evaluateHealthRules(
      [
        income('2026/12/01', '50000'),
        expense('2026/12/03', '居住', '5000', { 專案: '住家支出' }),
        expense('2026/12/25', '居住', '40000', { 專案: '住家支出' }),
      ],
      new Date(2026, 11, 1),
      config,
      [],
      { asOf },
    );
    // 5000/50000 = 10% → 不觸發 35% 門檻；若誤算 45000 會觸發
    expect(insights.some((i) => i.id === 'high-housing-burden')).toBe(false);
  });

  it('excludes late-month investment from open-month contribution', () => {
    const rows = getIncomeExpenseRows([
      income('2026/12/01', '50000'),
      expense('2026/12/05', '理財投資', '1000', { 子分類: '定期定額' }),
      expense('2026/12/28', '理財投資', '20000', { 子分類: '定期定額' }),
    ]);
    const window = {
      start: new Date(2026, 11, 1),
      end: new Date(2026, 11, 7, 23, 59, 59, 999),
    };
    expect(investmentContribution(rows, new Date(2026, 11, 1))).toBe(21000);
    expect(investmentContribution(rows, new Date(2026, 11, 1), window)).toBe(1000);
  });

  it('open-month KPI excludes future-dated transactions in the same month', () => {
    const records = [
      income('2026/12/01', '50000'),
      expense('2026/12/03', '餐飲', '1000'),
      expense('2026/12/25', '餐飲', '9000'),
    ];
    const open = computeHealthScore(records, new Date(2026, 11, 1), config, [], {
      asOf: new Date(2026, 11, 7),
    });
    expect(open.kpi.expense).toBe(1000);
    expect(open.kpi.income).toBe(50000);
  });

  it('personal budget score ignores shared-account overspend', () => {
    const budgets: BudgetRule[] = [{ id: '1', category: '餐飲', monthlyLimit: 5000 }];
    const records = [
      income('2026/07/01', '80000'),
      expense('2026/07/05', '餐飲', '1000', { '付款(轉出)': '現金', 專案: '正常開銷' }),
      expense('2026/07/06', '餐飲', '20000', {
        '付款(轉出)': '共享樂天帳戶',
        專案: '共同開銷',
      }),
      income('2026/06/01', '80000'),
      expense('2026/06/05', '餐飲', '2000'),
    ];
    const personal = computeHealthScore(records, new Date(2026, 6, 1), config, budgets, {
      ownership: 'personal',
      splitProjects: ['共同開銷'],
      asOf: new Date(2026, 11, 7),
    });
    const household = computeHealthScore(records, new Date(2026, 6, 1), config, budgets, {
      asOf: new Date(2026, 11, 7),
    });
    // 個人只花 1000 → 預算分應高；全戶含 20000 → 預算分應低
    expect(personal.breakdown.spendControl).toBeGreaterThan(household.breakdown.spendControl);
    expect(personal.breakdown.spendControl).toBe(HEALTH_SCORE_WEIGHTS.spendControl);
  });
});
