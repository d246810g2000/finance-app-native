import {
  computeHealthScore,
  computeCashflowMonth,
  computeCashFlowSplitMonth,
  computeCashflowSankey,
  computeCashflowSankeyLanes,
  computeExpenseStructure,
  computeSavingsAnalysis,
  evaluateHealthRules,
  detectRecurringCharges,
  getUpcomingPayments,
  computeBehaviorStats,
  buildMonthlyReport,
  evaluateAchievements,
  buildHealthDashboard,
  buildMonthlyAggregateCache,
  getIncomeExpenseRows,
  HEALTH_SCORE_WEIGHTS,
} from './financialHealthService';
import { RawRecord, BudgetRule, BudgetGlobalConfig } from '../../types';

const config: BudgetGlobalConfig = {
  includedProjects: ['正常開銷', '共同開銷', '住家支出'],
  splitProjects: [],
  projectGroups: {
    住家支出: 'fixed',
  },
};

const base = {
  '時間': '1400',
  '子分類': '測試',
  '幣別': 'TWD',
  '商家(公司)': '',
  '備註': '',
};

function expense(date: string, category: string, amount: string, extra: Partial<RawRecord> = {}): RawRecord {
  return {
    ...base,
    '日期': date,
    '分類': category,
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    '金額': amount,
    '專案': '正常開銷',
    ...extra,
  } as RawRecord;
}

function income(date: string, amount: string): RawRecord {
  return {
    ...base,
    '日期': date,
    '分類': '薪資',
    '付款(轉出)': '',
    '收款(轉入)': '銀行',
    '金額': amount,
    '專案': '',
    '商家(公司)': '公司',
  } as RawRecord;
}

describe('financialHealthService', () => {
  const july = new Date(2026, 6, 15);

  it('HEALTH_SCORE_WEIGHTS sum to 100', () => {
    const sum = Object.values(HEALTH_SCORE_WEIGHTS).reduce((a, b) => a + b, 0);
    expect(sum).toBe(100);
  });

  it('computeHealthScore returns KPIs and score when data exists', () => {
    const records = [
      income('2026/07/01', '80000'),
      expense('2026/07/05', '餐飲', '10000'),
      expense('2026/07/10', '交通', '5000'),
      income('2026/06/01', '80000'),
      expense('2026/06/05', '餐飲', '20000'),
      income('2026/05/01', '80000'),
      expense('2026/05/05', '餐飲', '18000'),
    ];
    const result = computeHealthScore(records, july, config, []);
    expect(result.insufficientData).toBe(false);
    expect(result.kpi.income).toBe(80000);
    expect(result.kpi.expense).toBe(15000);
    expect(result.kpi.net).toBe(65000);
    expect(result.kpi.savingsRate).toBeCloseTo(81.25, 1);
    expect(result.kpi.topExpenseCategory).toBe('餐飲');
    expect(result.score).toBeGreaterThan(50);
    expect(result.breakdown.livingSurplus).toBe(25);
    expect(result.breakdown.housingBurden).toBe(15);
  });

  it('computeHealthScore handles empty month without NaN', () => {
    const result = computeHealthScore([], july, config, []);
    expect(result.insufficientData).toBe(true);
    expect(result.score).toBeNull();
    expect(result.kpi.savingsRate).toBeNull();
  });

  it('computeHealthScore spendControl penalty when budget exceeded', () => {
    const budgets: BudgetRule[] = [{ id: '1', category: '餐飲', monthlyLimit: 5000 }];
    const records = [
      income('2026/07/01', '50000'),
      expense('2026/07/05', '餐飲', '8000'),
    ];
    const result = computeHealthScore(records, july, config, budgets);
    expect(result.breakdown.spendControl).toBeLessThanOrEqual(4);
  });

  it('computeHealthScore uses living surplus not investment-inflated savings', () => {
    const records = [
      income('2026/07/01', '50000'),
      {
        ...income('2026/07/02', '40000'),
        '分類': '投資收入',
        '子分類': '股利',
      },
      expense('2026/07/05', '餐飲', '45000'),
    ];
    const result = computeHealthScore(records, july, config, []);
    // 整體儲蓄仍为正，但生活結餘僅 5000/50000 = 10% → 18 分而非滿分
    expect(result.kpi.net).toBe(45000);
    expect(result.breakdown.livingSurplus).toBe(18);
  });

  it('computeHealthScore includes 房屋購置 in housing burden even when excluded from daily scope', () => {
    const records = [
      income('2026/07/01', '100000'),
      expense('2026/07/05', '餐飲', '10000', { '專案': '正常開銷' }),
      expense('2026/07/08', '居家生活', '40000', { '專案': '房屋購置' }),
      expense('2026/07/09', '居家', '5000', { '專案': '住家支出' }),
    ];
    const daily = computeHealthScore(records, july, config, [], {
      excludedProjects: ['房屋購置', '裝潢家具'],
      basePreparedRows: undefined,
    });
    // 日常支出不含房貸，但住房負擔 = 40000+5000 / 生活收入 100000 = 45% → 5 分
    expect(daily.kpi.expense).toBe(15000);
    expect(daily.breakdown.housingBurden).toBe(5);
  });

  it('computeHealthScore investmentHabit counts real 理財投資, not a three-month fee average', () => {
    const records = [
      income('2026/05/01', '100000'),
      expense('2026/05/10', '理財投資', '8000'),
      income('2026/06/01', '100000'),
      expense('2026/06/10', '理財投資', '8000'),
      income('2026/07/01', '100000'),
      expense('2026/07/10', '理財投資', '8000'),
      expense('2026/07/15', '餐飲', '10000'),
    ];
    const result = computeHealthScore(records, july, config, []);
    // 8000 / 100000 = 8% → 14 分。只看這個月，不跟前後月平均。
    expect(result.breakdown.investmentHabit).toBe(14);
  });

  it('investment income scores the month and brokerage fees do not', () => {
    const records = [
      income('2026/07/01', '100000'),
      {
        ...income('2026/07/06', '12000'),
        '分類': '投資收入',
        '子分類': '股票',
      },
      expense('2026/07/06', '費用', '500', { '子分類': '轉帳費用', '專案': '投資股票' }),
      expense('2026/07/15', '餐飲', '10000'),
    ];
    const result = computeHealthScore(records, july, config, []);
    expect(result.breakdown.investmentHabit).toBe(20);
  });

  it('fees alone are not treated as investment contribution', () => {
    const records = [
      income('2026/07/01', '100000'),
      expense('2026/07/06', '理財投資', '500', { '子分類': '手續費', '專案': '投資股票' }),
      expense('2026/07/15', '餐飲', '10000'),
    ];
    const result = computeHealthScore(records, july, config, []);
    expect(result.breakdown.investmentHabit).toBe(0);
  });

  it('a spike month is unstable without pulling the next month down with it', () => {
    const records: RawRecord[] = [];
    const months = ['2026/02', '2026/03', '2026/04', '2026/05', '2026/06', '2026/07', '2026/08', '2026/09'];
    months.forEach((month, index) => {
      records.push(income(`${month}/01`, '80000'));
      records.push(expense(`${month}/05`, '餐飲', index === 6 ? '80000' : '10000'));
    });
    const asOf = new Date(2026, 9, 6);
    const august = computeHealthScore(records, new Date(2026, 7, 1), config, [], { asOf });
    const september = computeHealthScore(records, new Date(2026, 8, 1), config, [], { asOf });
    expect(august.breakdown.stability).toBe(4);
    expect(september.breakdown.stability).toBe(HEALTH_SCORE_WEIGHTS.stability);
  });

  it('open month paces variable spending for stability but livingSurplus stays MTD', () => {
    const october = new Date(2026, 9, 1);
    const asOf = new Date(2026, 9, 6);
    const paced = computeHealthScore([
      income('2026/09/01', '80000'),
      expense('2026/09/05', '餐飲', '20000'),
      income('2026/10/01', '80000'),
      expense('2026/10/02', '餐飲', '40000'),
    ], october, config, [], { asOf });
    const closed = computeHealthScore([
      income('2026/10/01', '80000'),
      expense('2026/10/02', '餐飲', '40000'),
    ], october, config, [], { asOf: new Date(2026, 10, 1) });
    expect(paced.kpi.expense).toBe(40000);
    // 生活結餘用 MTD 實際（80000-40000 → 50%）→ 滿分；推估整月只進穩定度
    expect(paced.breakdown.livingSurplus).toBe(HEALTH_SCORE_WEIGHTS.livingSurplus);
    expect(closed.breakdown.livingSurplus).toBe(HEALTH_SCORE_WEIGHTS.livingSurplus);
    // 推估 ≈ 40000*(31/6) vs 上月完整 20000 → 極不穩
    expect(paced.breakdown.stability).toBe(4);

    const fixedStays = computeHealthScore([
      income('2026/10/01', '80000'),
      expense('2026/10/01', '居家', '20000', { '專案': '住家支出' }),
      expense('2026/10/02', '餐飲', '2000'),
    ], october, config, [], { asOf });
    expect(fixedStays.breakdown.livingSurplus).toBe(HEALTH_SCORE_WEIGHTS.livingSurplus);
  });

  it('open month keeps last month housing when this month has not posted yet', () => {
    const records = [
      income('2026/09/01', '100000'),
      expense('2026/09/08', '居家生活', '40000', { '專案': '房屋購置' }),
      income('2026/10/01', '100000'),
      expense('2026/10/03', '餐飲', '1000'),
    ];
    const result = computeHealthScore(records, new Date(2026, 9, 1), config, [], {
      asOf: new Date(2026, 9, 6),
    });
    expect(result.breakdown.housingBurden).toBe(5);
  });

  it('computeCashflowMonth splits fixed vs variable', () => {
    const records = [
      income('2026/07/01', '100000'),
      expense('2026/07/05', '居家', '20000', { '專案': '住家支出' }),
      expense('2026/07/06', '餐飲', '10000', { '專案': '正常開銷' }),
    ];
    const cf = computeCashflowMonth(records, july, config);
    expect(cf.income).toBe(100000);
    expect(cf.fixedExpense).toBe(20000);
    expect(cf.variableExpense).toBe(10000);
    expect(cf.remainder).toBe(70000);
  });

  it('computeCashFlowSplitMonth separates investment vs living by category', () => {
    const records = [
      income('2026/07/01', '80000'),
      {
        ...income('2026/07/02', '500'),
        '分類': '投資收入',
        '子分類': '利息',
        '專案': '正常開銷',
      },
      expense('2026/07/05', '餐飲', '10000'),
      expense('2026/07/06', '理財投資', '100', { '子分類': '手續費' }),
    ];
    const split = computeCashFlowSplitMonth(records, july, config);
    expect(split.livingIncome).toBe(80000);
    expect(split.investmentIncome).toBe(500);
    expect(split.livingExpense).toBe(10000);
    expect(split.investmentExpense).toBe(100);
    expect(split.livingNet).toBe(70000);
    expect(split.investmentNet).toBe(400);
  });

  it('computeCashflowSankey builds income-to-destination flows', () => {
    const records = [
      income('2026/07/01', '80000'),
      {
        ...income('2026/07/02', '5000'),
        '分類': '一般收入',
        '子分類': '資產轉入',
      },
      expense('2026/07/05', '居家', '20000', { '專案': '住家支出' }),
      expense('2026/07/06', '餐飲', '30000', { '專案': '正常開銷' }),
      expense('2026/07/07', '理財投資', '15000', { '專案': '正常開銷' }),
    ];
    const sankey = computeCashflowSankey(records, july, config);
    expect(sankey.income).toBe(85000);
    expect(sankey.expense).toBe(65000);
    expect(sankey.expenseRatio).toBeCloseTo((65000 / 85000) * 100, 5);
    expect(sankey.sources.map((s) => s.label).sort()).toEqual(['薪資', '資產轉入'].sort());
    expect(sankey.destinations.find((d) => d.id === 'dst-fixed')?.amount).toBe(20000);
    expect(sankey.destinations.find((d) => d.id === 'dst-variable')?.amount).toBe(30000);
    expect(sankey.destinations.find((d) => d.id === 'dst-invest')?.amount).toBe(15000);
    expect(sankey.destinations.find((d) => d.id === 'dst-surplus')?.amount).toBe(20000);
    expect(sankey.links.some((l) => l.sourceId === 'hub-income' && l.targetId === 'dst-variable')).toBe(true);
  });

  it('computeCashflowSankey splits shared-project salary in the all view', () => {
    const records = [
      {
        ...income('2026/05/05', '1363'),
        '分類': '一般收入',
        '子分類': '公司薪資',
        '收款(轉入)': '富邦銀行',
        '專案': '正常開銷',
      },
      {
        ...income('2026/05/05', '80000'),
        '分類': '一般收入',
        '子分類': '公司薪資',
        '收款(轉入)': '共享樂天帳戶',
        '專案': '共同開銷',
      },
      expense('2026/05/06', '餐飲', '10000'),
    ];
    const may = new Date(2026, 4, 1);
    const sankey = computeCashflowSankey(records, may, config, {
      splitProjects: ['共同開銷'],
    });
    expect(sankey.income).toBe(41363);
    expect(sankey.sources.map((s) => s.label).sort()).toEqual(['公司薪資', '共享薪資'].sort());
    expect(sankey.sources.find((s) => s.label === '公司薪資')?.amount).toBe(1363);
    expect(sankey.sources.find((s) => s.label === '共享薪資')?.amount).toBe(40000);

    const sharedOnly = computeCashflowSankey(records, may, config, {
      ownership: 'shared',
      splitProjects: ['共同開銷'],
    });
    expect(sharedOnly.sources.map((s) => s.label)).toEqual(['公司薪資']);
    expect(sharedOnly.sources[0]?.amount).toBe(40000);
  });

  it('computeCashflowSankeyLanes separates personal and shared flows', () => {
    const records = [
      {
        ...income('2026/05/05', '1363'),
        '分類': '一般收入',
        '子分類': '公司薪資',
        '收款(轉入)': '富邦銀行',
        '專案': '正常開銷',
      },
      {
        ...income('2026/05/05', '80000'),
        '分類': '一般收入',
        '子分類': '公司薪資',
        '收款(轉入)': '共享樂天帳戶',
        '專案': '共同開銷',
      },
      expense('2026/05/06', '餐飲', '5000', { '付款(轉出)': '富邦銀行', '專案': '正常開銷' }),
      {
        ...expense('2026/05/07', '餐飲', '20000'),
        '付款(轉出)': '共享樂天帳戶',
        '專案': '共同開銷',
      },
    ];
    const may = new Date(2026, 4, 1);
    const lanes = computeCashflowSankeyLanes(records, may, config, {
      splitProjects: ['共同開銷'],
    });

    expect(lanes.personal.income).toBe(1363);
    expect(lanes.personal.expense).toBe(5000);
    expect(lanes.personal.sources.map((s) => s.label)).toEqual(['公司薪資']);

    expect(lanes.shared.income).toBe(40000);
    expect(lanes.shared.expense).toBe(10000);
    expect(lanes.shared.sources.map((s) => s.label)).toEqual(['公司薪資']);
  });

  it('computeExpenseStructure includes vs previous month', () => {
    const records = [
      expense('2026/07/05', '餐飲', '30000'),
      expense('2026/07/06', '交通', '10000'),
      expense('2026/06/05', '餐飲', '20000'),
    ];
    const structure = computeExpenseStructure(records, july);
    expect(structure[0].name).toBe('餐飲');
    expect(structure[0].pct).toBeCloseTo(75, 0);
    expect(structure[0].deltaPct).toBeCloseTo(50, 0);
  });

  it('computeSavingsAnalysis finds best and worst months', () => {
    const records = [
      income('2026/05/01', '100000'),
      expense('2026/05/05', '餐飲', '10000'),
      income('2026/06/01', '100000'),
      expense('2026/06/05', '餐飲', '90000'),
      income('2026/07/01', '100000'),
      expense('2026/07/05', '餐飲', '40000'),
    ];
    const analysis = computeSavingsAnalysis(records, july, 3);
    expect(analysis.best?.monthKey).toBe('2026-05');
    expect(analysis.worst?.monthKey).toBe('2026-06');
    expect(analysis.averageRate).not.toBeNull();
  });

  it('evaluateHealthRules detects expense > income and low savings', () => {
    const records = [
      income('2026/07/01', '10000'),
      expense('2026/07/05', '餐飲', '15000'),
    ];
    const insights = evaluateHealthRules(records, july, config, []);
    expect(insights.some((i) => i.id === 'expense-gt-income')).toBe(true);
    expect(insights.some((i) => i.id === 'low-savings')).toBe(true);
    expect(insights.some((i) => i.id === 'low-living-surplus')).toBe(true);
    expect(insights.find((i) => i.id === 'expense-gt-income')?.title).toContain('全部｜');
  });

  it('evaluateHealthRules prefixes personal scope on titles', () => {
    const records = [
      { ...income('2026/07/01', '10000'), '收款(轉入)': '富邦銀行', '專案': '正常開銷' },
      expense('2026/07/05', '餐飲', '15000', { '付款(轉出)': '現金', '專案': '正常開銷' }),
    ];
    const insights = evaluateHealthRules(records, july, config, [], {
      ownership: 'personal',
    });
    expect(insights.find((i) => i.id === 'expense-gt-income')?.title).toContain('個人｜');
  });

  it('over-budget uses included budget projects and the budget page limit', () => {
    const budgets: BudgetRule[] = [{ id: '1', category: '餐飲', monthlyLimit: 5000 }];
    const outside = evaluateHealthRules([
      expense('2026/07/05', '餐飲', '8000', { '專案': '裝潢家具' }),
    ], july, config, budgets);
    expect(outside.some((item) => item.id === 'over-budget-餐飲')).toBe(false);

    const inside = evaluateHealthRules([
      expense('2026/07/05', '餐飲', '8000'),
    ], july, config, budgets);
    expect(inside.find((item) => item.id === 'over-budget-餐飲')?.title).toBe('預算｜餐飲超過預算');
  });

  it('evaluateHealthRules detects 3-month category rise', () => {
    const records = [
      expense('2026/05/05', '娛樂', '1000'),
      expense('2026/06/05', '娛樂', '2000'),
      expense('2026/07/05', '娛樂', '3000'),
      income('2026/07/01', '50000'),
    ];
    const insights = evaluateHealthRules(records, july, config, []);
    expect(insights.some((i) => i.id === 'cat-rise-娛樂')).toBe(true);
  });

  it('detectRecurringCharges finds monthly Netflix-like pattern', () => {
    const records = [
      expense('2026/04/10', '訂閱', '390', { '商家(公司)': 'Netflix' }),
      expense('2026/05/10', '訂閱', '390', { '商家(公司)': 'Netflix' }),
      expense('2026/06/10', '訂閱', '390', { '商家(公司)': 'Netflix' }),
      expense('2026/07/10', '訂閱', '390', { '商家(公司)': 'Netflix' }),
    ];
    const charges = detectRecurringCharges(records);
    expect(charges.some((c) => c.merchant.includes('Netflix'))).toBe(true);
    const netflix = charges.find((c) => c.merchant.includes('Netflix'))!;
    expect(netflix.source).toBe('inferred');
    expect(netflix.intervalDays).toBeGreaterThanOrEqual(28);
    expect(netflix.intervalDays).toBeLessThanOrEqual(35);
    const upcoming = getUpcomingPayments(charges, new Date(2026, 6, 11));
    expect(upcoming.length).toBeGreaterThan(0);
    expect(upcoming[0].chargeId).toBe(netflix.id);
  });

  it('computeBehaviorStats aggregates weekday and month thirds', () => {
    // 2026-07-06 is Monday
    const records = [
      expense('2026/07/06', '餐飲', '800', { '時間': '2000' }),
      expense('2026/07/07', '餐飲', '900', { '時間': '1300' }),
      expense('2026/07/25', '娛樂', '5000', { '時間': '2100', '商家(公司)': 'Apple' }),
      expense('2026/07/03', '交通', '200', { '時間': '0800' }),
      expense('2026/07/15', '餐飲', '300', { '時間': '1200' }),
    ];
    const stats = computeBehaviorStats(records, july);
    expect(stats.txnCount).toBe(5);
    expect(stats.largestTxn?.merchant).toContain('Apple');
    expect(stats.maxSpendDay?.date).toBe('2026/07/25');
    expect(stats.byMonthThird[2].amount).toBe(5000);
    expect(stats.byWeekday[1].amount).toBe(800); // Monday
  });

  it('buildMonthlyReport and achievements', () => {
    const records = [
      income('2026/05/01', '100000'),
      expense('2026/05/05', '餐飲', '20000'),
      income('2026/06/01', '100000'),
      expense('2026/06/05', '餐飲', '20000'),
      income('2026/07/01', '100000'),
      expense('2026/07/05', '餐飲', '20000'),
    ];
    const report = buildMonthlyReport(records, july);
    expect(report.income).toBe(100000);
    expect(report.topCategory).toBe('餐飲');
    expect(report.savingsRate).toBeCloseTo(80, 0);

    const achievements = evaluateAchievements(records, july, config, [
      { id: '1', category: '餐飲', monthlyLimit: 50000 },
    ], { asOf: new Date(2026, 11, 7) });
    expect(achievements.find((a) => a.id === 'pos-cashflow-3m')?.unlocked).toBe(true);
    expect(achievements.find((a) => a.id === 'savings-30')?.unlocked).toBe(true);
    expect(achievements.find((a) => a.id === 'no-overspend')?.unlocked).toBe(true);

    const openMonth = evaluateAchievements(records, new Date(2026, 11, 1), config, [
      { id: '1', category: '餐飲', monthlyLimit: 50000 },
    ], { asOf: new Date(2026, 11, 7) });
    expect(openMonth.every((a) => a.unlocked === false)).toBe(true);
  });

  it('ownership follows the asset page account lists and still halves split projects', () => {
    const records = [
      { ...income('2026/07/01', '80000'), '收款(轉入)': '富邦銀行', '專案': '正常開銷' },
      expense('2026/07/05', '醫療保健', '1052', { '專案': '正常開銷', '付款(轉出)': '玉山 UBear 卡' }),
      expense('2026/07/06', '餐飲', '20000', { '專案': '共同開銷', '付款(轉出)': '現金' }),
      expense('2026/07/07', '居家生活', '30000', { '專案': '裝潢家具', '付款(轉出)': '現金' }),
      expense('2026/07/08', '餐飲', '800', { '專案': '', '付款(轉出)': '共享樂天帳戶' }),
      { ...income('2026/07/09', '5000'), '分類': '投資收入', '專案': '投資股票', '收款(轉入)': '股票' },
    ];
    const splitProjects = ['共同開銷', '住家支出'];
    const personal = computeHealthScore(records, july, config, [], {
      ownership: 'personal',
      splitProjects,
    });
    expect(personal.kpi.income).toBe(85000);
    expect(personal.kpi.expense).toBe(0);

    const shared = computeHealthScore(records, july, config, [], {
      ownership: 'shared',
      splitProjects,
    });
    expect(shared.kpi.income).toBe(0);
    expect(shared.kpi.expense).toBe(41852);

    const all = computeHealthScore(records, july, config, [], { splitProjects });
    expect(all.kpi.income).toBe(85000);
    expect(all.kpi.expense).toBe(41852);
  });

  it('keeps 投資股票 with its account, and halves split-project income', () => {
    const records = [
      { ...income('2026/07/01', '3000'), '分類': '投資收入', '子分類': '股息', '專案': '投資股票', '收款(轉入)': '股票' },
      expense('2026/07/02', '理財投資', '500', { '專案': '投資股票', '付款(轉出)': '股票' }),
      expense('2026/07/03', '餐飲', '1000', { '專案': '正常開銷', '付款(轉出)': '現金' }),
      { ...income('2026/07/04', '80000'), '專案': '共同開銷', '收款(轉入)': '共享樂天帳戶' },
    ];
    const splitProjects = ['共同開銷'];
    const personal = computeHealthScore(records, july, config, [], {
      ownership: 'personal',
      splitProjects,
    });
    expect(personal.kpi.income).toBe(3000);
    expect(personal.kpi.expense).toBe(1500);

    const shared = computeHealthScore(records, july, config, [], {
      ownership: 'shared',
      splitProjects,
    });
    expect(shared.kpi.income).toBe(40000);
    expect(shared.kpi.expense).toBe(0);

    const all = computeHealthScore(records, july, config, [], { splitProjects });
    expect(all.kpi.income).toBe(43000);
    expect(all.kpi.expense).toBe(1500);
  });

  it('halves 投資股票 income only when it lands in a shared account', () => {
    const records = [
      { ...income('2026/07/04', '3495'), '分類': '投資收入', '子分類': '股息', '專案': '投資股票', '收款(轉入)': 'Line bank' },
      { ...income('2026/07/04', '5707'), '分類': '投資收入', '子分類': '股息', '專案': '投資股票', '收款(轉入)': '共享樂天帳戶' },
    ];
    const personal = computeHealthScore(records, july, config, [], { ownership: 'personal' });
    const shared = computeHealthScore(records, july, config, [], { ownership: 'shared' });
    expect(personal.kpi.income).toBe(3495);
    expect(shared.kpi.income).toBe(2854);
  });

  it('drops 代付 income and opening balances from both income and expense', () => {
    const records = [
      income('2026/07/01', '50000'),
      { ...income('2026/07/02', '3000'), '分類': '代付', '子分類': '代付' },
      { ...income('2026/07/03', '2000'), '分類': '其他', '子分類': '代付' },
      { ...income('2026/07/04', '1200000'), '分類': '一般收入', '子分類': '初始設定' },
      expense('2026/07/05', '其他', '3000', { '子分類': '代付' }),
    ];
    const result = computeHealthScore(records, july, config, []);
    expect(result.kpi.income).toBe(50000);
    expect(result.kpi.expense).toBe(0);
  });

  it('keeps 小伊轉帳 as income and halves it when 共同開銷 is a split project', () => {
    const records = [
      { ...income('2026/07/01', '80000'), '分類': '小伊轉帳', '子分類': '轉帳', '專案': '共同開銷', '收款(轉入)': '共享樂天帳戶' },
    ];
    expect(computeHealthScore(records, july, config, []).kpi.income).toBe(80000);
    expect(computeHealthScore(records, july, config, [], { splitProjects: ['共同開銷'] }).kpi.income).toBe(40000);
  });

  it('personal scope excludes travel projects and untagged records', () => {
    const records = [
      { ...income('2026/07/01', '80000'), '收款(轉入)': '富邦銀行', '專案': '正常開銷' },
      { ...income('2026/07/02', '9000'), '收款(轉入)': '富邦銀行', '專案': '' },
      expense('2026/07/05', '餐飲', '10000', { '專案': '正常開銷', '付款(轉出)': '現金' }),
      expense('2026/07/11', '餐飲', '3000', { '專案': '', '付款(轉出)': '現金' }),
      expense('2026/07/12', '旅遊', '20000', { '專案': '260701-日本', '付款(轉出)': '現金' }),
      expense('2026/07/13', '旅遊', '8000', { '專案': '260701-日本', '付款(轉出)': '共享樂天帳戶' }),
    ];
    const personal = computeHealthScore(records, july, config, [], { ownership: 'personal' });
    expect(personal.kpi.income).toBe(80000);
    expect(personal.kpi.expense).toBe(10000);

    const shared = computeHealthScore(records, july, config, [], { ownership: 'shared' });
    expect(shared.kpi.expense).toBe(8000);

    const all = computeHealthScore(records, july, config, []);
    expect(all.kpi.income).toBe(89000);
    expect(all.kpi.expense).toBe(41000);
  });

  it('counts 住家支出 and 裝潢家具 as shared even when paid from a personal account', () => {
    const records = [
      expense('2026/07/05', '居家', '10000', { '專案': '住家支出', '付款(轉出)': '現金' }),
      expense('2026/07/06', '居家生活', '8000', { '專案': '裝潢家具', '付款(轉出)': '富邦銀行' }),
      expense('2026/07/07', '餐飲', '4000', { '專案': '正常開銷', '付款(轉出)': '現金' }),
    ];
    const splitProjects = ['共同開銷', '住家支出', '裝潢家具', '房屋購置'];
    const personal = computeHealthScore(records, july, config, [], { ownership: 'personal', splitProjects });
    expect(personal.kpi.expense).toBe(4000);

    const shared = computeHealthScore(records, july, config, [], { ownership: 'shared', splitProjects });
    expect(shared.kpi.expense).toBe(9000);
  });

  it('halves 住家支出 once even when the payment account is also shared', () => {
    const records = [
      expense('2026/07/05', '居家', '10000', { '專案': '住家支出', '付款(轉出)': '共享現金帳戶' }),
      expense('2026/07/06', '餐飲', '4000', { '專案': '正常開銷', '付款(轉出)': '現金' }),
    ];
    const result = computeHealthScore(records, july, config, [], {
      splitProjects: ['共同開銷', '住家支出'],
    });
    expect(result.kpi.expense).toBe(9000);
  });

  it('daily mode excludes capital, event, and travel projects across dashboard', () => {
    const records = [
      income('2026/07/01', '100000'),
      expense('2026/07/05', '餐飲', '10000', { '專案': '正常開銷' }),
      expense('2026/07/10', '居家生活', '30000', { '專案': '裝潢家具' }),
      expense('2026/07/12', '旅遊', '20000', { '專案': '260701-日本' }),
    ];

    const dashboard = buildHealthDashboard(records, july, config, [], {
      excludedProjects: ['裝潢家具'],
      excludeTravelProjects: true,
    });

    expect(dashboard.health.kpi.expense).toBe(10000);
    expect(dashboard.cashflow.variableExpense).toBe(10000);
    expect(dashboard.structure.map((item) => item.name)).toEqual(['餐飲']);
    expect(dashboard.behavior.txnCount).toBe(1);
    expect(dashboard.report.expense).toBe(10000);
  });

  it('project lens keeps only capital, event, and travel cashflow', () => {
    const records = [
      income('2026/07/01', '100000'),
      expense('2026/07/05', '餐飲', '10000', { '專案': '正常開銷' }),
      expense('2026/07/10', '居家生活', '30000', { '專案': '裝潢家具' }),
      expense('2026/07/12', '旅遊', '20000', { '專案': '260701-日本' }),
      {
        ...income('2026/07/20', '8000'),
        '分類': '投資收入',
        '專案': '投資股票',
      },
    ];
    const scope = {
      excludedProjects: ['裝潢家具', '投資股票'],
      excludeTravelProjects: true,
      projectLens: 'project' as const,
    };

    const dashboard = buildHealthDashboard(records, july, config, [], scope);
    expect(dashboard.health.kpi.expense).toBe(50000);
    expect(dashboard.health.kpi.income).toBe(8000);

    const rows = getIncomeExpenseRows(records, scope);
    expect(rows.map((row) => row['專案']).sort()).toEqual(['260701-日本', '投資股票', '裝潢家具']);
  });

  it('monthly cache aggregates each month once with fixed and variable totals', () => {
    const records = [
      income('2026/07/01', '100000'),
      expense('2026/07/05', '居家', '20000', { '專案': '住家支出' }),
      expense('2026/07/06', '餐飲', '10000', { '專案': '正常開銷' }),
      expense('2026/06/06', '餐飲', '8000', { '專案': '正常開銷' }),
    ];

    const cache = buildMonthlyAggregateCache(getIncomeExpenseRows(records), config);
    expect(cache.get('2026-07')).toMatchObject({
      income: 100000,
      expense: 30000,
      fixedExpense: 20000,
      variableExpense: 10000,
      expenseCount: 2,
    });
    expect(cache.get('2026-06')?.expense).toBe(8000);
  });
});
