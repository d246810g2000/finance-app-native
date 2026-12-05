import type { BudgetGlobalConfig, BudgetRule, RawRecord } from '../types';
import { buildRecordIndex } from '../services/core/recordIndex';
import {
  buildAssistantContext,
  buildPromptContext,
  hasAssistantData,
  serializeAssistantContext,
  summarizeAssistantContext,
  type AssistantContext,
} from '../services/ai/aiContext';

const base = {
  '時間': '1200',
  '子分類': '測試',
  '幣別': 'TWD',
  '商家(公司)': '',
  '備註': '',
};

function record(overrides: Partial<RawRecord>): RawRecord {
  return { ...base, ...overrides } as RawRecord;
}

const TODAY = new Date(2026, 2, 15); // 2026-03-15

const config: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '共同開銷', '住家支出'],
  splitProjects: ['共同開銷'],
  projectGroups: { 住家支出: 'fixed' },
};

const budgets: BudgetRule[] = [
  { id: 'food', category: '餐飲食品', monthlyLimit: 12000 },
];

function sampleRecords(): RawRecord[] {
  return [
    // 2026-01
    record({
      id: 'jan-income',
      '日期': '2026/01/05',
      '分類': '薪資',
      '收款(轉入)': '銀行A',
      '付款(轉出)': '',
      '金額': '60000',
      '專案': '',
      '商家(公司)': '公司',
    }),
    record({
      id: 'jan-food',
      '日期': '2026/01/10',
      '分類': '餐飲食品',
      '收款(轉入)': '',
      '付款(轉出)': '信用卡A',
      '金額': '10000',
      '專案': '正常開銷',
      '商家(公司)': '早餐店',
      '備註': '我的秘密備註',
    }),
    // 轉帳：不列入收支
    record({
      id: 'jan-transfer',
      '日期': '2026/01/15',
      '分類': '轉帳',
      '收款(轉入)': '銀行B',
      '付款(轉出)': '銀行A',
      '金額': '5000',
      '專案': '',
    }),
    // 代付：不列入收支
    record({
      id: 'jan-behalf',
      '日期': '2026/01/20',
      '分類': '代付',
      '收款(轉入)': '',
      '付款(轉出)': '現金',
      '金額': '3000',
      '專案': '',
    }),
    // 2026-02
    record({
      id: 'feb-income',
      '日期': '2026/02/05',
      '分類': '薪資',
      '收款(轉入)': '銀行A',
      '付款(轉出)': '',
      '金額': '50000',
      '專案': '',
      '商家(公司)': '公司',
    }),
    record({
      id: 'feb-shared',
      '日期': '2026/02/08',
      '分類': '居家生活',
      '收款(轉入)': '',
      '付款(轉出)': '信用卡A',
      '金額': '20000',
      '專案': '共同開銷',
    }),
    record({
      id: 'feb-untagged',
      '日期': '2026/02/09',
      '分類': '其他',
      '收款(轉入)': '',
      '付款(轉出)': '信用卡A',
      '金額': '5000',
      '專案': '',
    }),
    // 同日同額同分類同帳戶：重複候選
    record({
      id: 'feb-dup-1',
      '日期': '2026/02/11',
      '分類': '其他',
      '收款(轉入)': '',
      '付款(轉出)': '信用卡A',
      '金額': '300',
      '專案': '',
    }),
    record({
      id: 'feb-dup-2',
      '日期': '2026/02/11',
      '分類': '其他',
      '收款(轉入)': '',
      '付款(轉出)': '信用卡A',
      '金額': '300',
      '專案': '',
      '時間': '',
    }),
    // 2026-03（本月，尚未結束）
    record({
      id: 'mar-food',
      '日期': '2026/03/10',
      '分類': '餐飲食品',
      '收款(轉入)': '',
      '付款(轉出)': '信用卡A',
      '金額': '2000',
      '專案': '正常開銷',
      '商家(公司)': '咖啡店',
    }),
    // 未來日期
    record({
      id: 'apr-future',
      '日期': '2026/04/01',
      '分類': '其他',
      '收款(轉入)': '',
      '付款(轉出)': '現金',
      '金額': '999',
      '專案': '',
    }),
  ];
}

function build(records = sampleRecords()) {
  return buildAssistantContext({
    index: buildRecordIndex(records),
    budgetConfig: config,
    budgets,
    today: TODAY,
  });
}

describe('buildAssistantContext', () => {
  it('excludes transfers and paid-on-behalf records from income and expense', () => {
    const context = build();
    const jan = context.monthly.find(point => point.month === '2026-01');
    expect(jan?.income).toBe(60000);
    expect(jan?.expense).toBe(10000);
    expect(jan?.net).toBe(50000);
  });

  it('halves expenses from split projects', () => {
    const context = build();
    const feb = context.monthly.find(point => point.month === '2026-02');
    // 20,000 共同開銷折半 + 5,000 未標 + 300 + 300
    expect(feb?.expense).toBe(15600);
    const shared = context.expenseByProject.find(item => item.name === '共同開銷');
    expect(shared?.amount).toBe(10000);
  });

  it('uses the last 12 completed months for the summary', () => {
    const context = build();
    expect(context.summary.months).toBe(2);
    expect(context.summary.income).toBe(110000);
    expect(context.summary.expense).toBe(25600);
    expect(context.summary.net).toBe(84400);
    expect(context.summary.savingsRate).toBe(76.7);
    expect(context.summary.dailyLivingExpense).toBe(20000);
    expect(context.summary.untaggedExpense).toBe(5600);
    expect(context.summary.averageMonthlyDailyLivingExpense).toBe(10000);
    expect(context.summary.averageMonthlyUntaggedExpense).toBe(2800);
  });

  it('excludes capital and travel projects from daily living expense', () => {
    const context = buildAssistantContext({
      index: buildRecordIndex([
        record({
          '日期': '2026/01/10',
          '分類': '餐飲食品',
          '收款(轉入)': '',
          '付款(轉出)': '現金',
          '金額': '1000',
          '專案': '正常開銷',
        }),
        record({
          '日期': '2026/01/11',
          '分類': '居家生活',
          '收款(轉入)': '',
          '付款(轉出)': '現金',
          '金額': '50000',
          '專案': '裝潢家具',
        }),
        record({
          '日期': '2026/01/12',
          '分類': '休閒娛樂',
          '收款(轉入)': '',
          '付款(轉出)': '現金',
          '金額': '20000',
          '專案': '260101-東京',
        }),
      ]),
      today: TODAY,
    });

    expect(context.summary.expense).toBe(71000);
    expect(context.summary.livingExpense).toBe(71000);
    expect(context.summary.dailyLivingExpense).toBe(1000);
    expect(context.summary.untaggedExpense).toBe(0);
  });

  it('marks the current month as partial and keeps future months out of the summary', () => {
    const context = build();
    const mar = context.monthly.find(point => point.month === '2026-03');
    expect(mar?.isPartial).toBe(true);
    expect(context.monthly.some(point => point.month === '2026-04')).toBe(false);
    expect(context.summary.expense).toBe(25600);
    expect(context.period.end).toBe('2026-04-01');
  });

  it('exposes recent monthly category detail without future months', () => {
    const context = build();
    expect(context.recentMonthlyCategories.map(item => item.month)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
    ]);
    const feb = context.recentMonthlyCategories.find(item => item.month === '2026-02');
    expect(feb?.totalExpense).toBe(15600);
    expect(feb?.categories.find(item => item.name === '居家生活')?.amount).toBe(10000);
    expect(feb?.otherAmount).toBe(0);
  });

  it('reports untagged spending and data-quality counts', () => {
    const context = build();
    expect(context.dataQuality.untaggedExpenseCount).toBe(4);
    expect(context.dataQuality.untaggedExpenseAmount).toBe(6599);
    expect(context.dataQuality.futureDatedCount).toBe(1);
    expect(context.dataQuality.missingTimeCount).toBe(1);
    expect(context.dataQuality.duplicateCandidateGroups).toBe(1);
    expect(context.dataQuality.foreignCurrencyCount).toBe(0);
  });

  it('keeps account assets, liabilities and net worth consistent', () => {
    const context = build();
    expect(context.accounts.assets).toBe(110000);
    expect(context.accounts.liabilities).toBe(40600);
    expect(context.accounts.netWorth).toBe(69400);
    expect(context.accounts.netWorth).toBe(
      context.accounts.assets - context.accounts.liabilities,
    );
    const card = context.accounts.top.find(item => item.name === '信用卡A');
    expect(card?.balance).toBe(-37600);
  });

  it('does not claim portfolio market value without quotes', () => {
    const context = build();
    expect(context.portfolio.hasMarketQuotes).toBe(false);
    expect(context.portfolio.totalCost).toBe(0);
    expect(context.portfolio.holdings).toHaveLength(0);
  });

  it('precomputes month-over-month category deltas for the model', () => {
    const changes = build().categoryChanges;
    expect(changes?.currentMonth).toBe('2026-03');
    expect(changes?.previousMonth).toBe('2026-02');
    expect(changes?.currentIsPartial).toBe(true);
    expect(changes?.totalDelta).toBe(-13600);
    expect(changes?.changes[0]).toMatchObject({
      name: '居家生活',
      current: 0,
      previous: 10000,
      delta: -10000,
      direction: 'down',
    });
    expect(changes?.changes.find(item => item.name === '餐飲食品')).toMatchObject({
      current: 2000,
      previous: 0,
      delta: 2000,
      direction: 'up',
    });
    expect(changes?.other).toEqual({ current: 0, previous: 0, delta: 0 });
  });

  it('includes the current month budget status when budgets exist', () => {
    const context = build();
    expect(context.budget?.month).toBe('2026-03');
    expect(context.budget?.totalDailySpent).toBe(2000);
    expect(context.budget?.totalDailyRemaining).toBe(10000);
    expect(context.budget?.items[0].category).toBe('餐飲食品');
    expect(context.budget?.items[0].spent).toBe(2000);
    expect(context.budget?.items[0].remaining).toBe(10000);
    expect(context.budget?.items[0].percentage).toBe(16.7);
  });

  it('never serializes raw notes', () => {
    const serialized = serializeAssistantContext(build());
    expect(serialized).not.toContain('我的秘密備註');
    expect(serialized).toContain('早餐店');
  });

  it('trims the prompt context for small token budgets', () => {
    const baseContext = build();
    const month = baseContext.monthly[0];
    const amountItem = (index: number) => ({
      name: `分類${index}`,
      amount: 1000 + index * 100,
      share: 1,
    });

    const context: AssistantContext = {
      ...baseContext,
      monthly: Array.from({ length: 12 }, (_, index) => ({
        ...month,
        month: `2026-${String(index + 1).padStart(2, '0')}`,
      })),
      expenseByCategory: Array.from({ length: 10 }, (_, index) => amountItem(index)),
      incomeBySource: Array.from({ length: 6 }, (_, index) => amountItem(index)),
      expenseByProject: Array.from({ length: 10 }, (_, index) => amountItem(index)),
      topMerchants: Array.from({ length: 8 }, (_, index) => amountItem(index)),
      accounts: {
        ...baseContext.accounts,
        top: Array.from({ length: 8 }, (_, index) => ({
          name: `帳戶${index}`,
          category: '銀行',
          balance: 1000 + index,
        })),
      },
      portfolio: {
        ...baseContext.portfolio,
        holdings: Array.from({ length: 8 }, (_, index) => ({
          name: `持股${index}`,
          account: '證券',
          shares: 1,
          cost: 1000 + index,
          share: 1,
        })),
      },
      recurringCandidates: Array.from({ length: 8 }, (_, index) => ({
        merchant: `店家${index}`,
        amount: 100,
        intervalDays: 30,
        occurrences: 3,
        lastDate: '2026/01/01',
        nextDate: '2026/02/01',
        source: index % 2 === 0 ? 'periodic' as const : 'inferred' as const,
      })),
      budget: {
        ...baseContext.budget!,
        items: Array.from({ length: 6 }, (_, index) => ({
          category: `預算${index}`,
          limit: 1000,
          spent: 100,
          remaining: 900,
          percentage: 10,
          status: 'safe',
        })),
      },
    };

    const full = buildPromptContext(context, 'full');
    const compact = buildPromptContext(context, 'compact');
    const minimal = buildPromptContext(context, 'minimal');

    expect(full.monthly).toHaveLength(12);
    expect(compact.monthly).toHaveLength(6);
    expect(minimal.monthly).toHaveLength(4);
    expect(compact.expenseByCategory).toHaveLength(6);
    expect(compact.topMerchants).toHaveLength(4);
    expect(compact.accounts.top).toHaveLength(5);
    expect(compact.portfolio.holdings).toHaveLength(4);
    expect(compact.recurringCandidates).toHaveLength(4);
    expect(compact.budget?.items).toHaveLength(3);
    expect(serializeAssistantContext(context, { profile: 'compact' }).length)
      .toBeLessThan(serializeAssistantContext(context, { profile: 'full' }).length);
  });

  it('handles an empty dataset', () => {
    const context = buildAssistantContext({
      index: buildRecordIndex([]),
      budgetConfig: config,
      budgets,
      today: TODAY,
    });
    expect(hasAssistantData(context)).toBe(false);
    expect(context.period.recordCount).toBe(0);
    expect(context.monthly).toEqual([]);
    expect(context.summary.income).toBe(0);
    expect(context.summary.savingsRate).toBeNull();
    expect(context.notes.some(note => note.includes('沒有任何交易資料'))).toBe(true);
  });

  it('produces a one-line summary for debugging', () => {
    expect(summarizeAssistantContext(build())).toContain('收入 $110000');
  });
});
