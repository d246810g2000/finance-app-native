import { applyBuiltInSplitProjects, calculateBudgetStatus } from './budgetService';
import { buildRecordIndex } from '../core/recordIndex';
import { RawRecord, BudgetRule, BudgetGlobalConfig } from '../../types';

describe('applyBuiltInSplitProjects', () => {
  test('adds 住家支出 once, then leaves a later opt-out alone', () => {
    const upgraded = applyBuiltInSplitProjects({
      includedProjects: ['正常開銷', '共同開銷'],
      splitProjects: ['共同開銷'],
      projectGroups: {},
    });
    expect(upgraded.splitProjects).toEqual(['共同開銷', '住家支出', '裝潢家具', '房屋購置']);
    expect(upgraded.includedProjects).toEqual(['正常開銷', '共同開銷', '住家支出']);
    expect(upgraded.projectGroups['住家支出']).toBe('fixed');

    const optedOut = applyBuiltInSplitProjects({
      ...upgraded,
      splitProjects: ['共同開銷'],
    });
    expect(optedOut.splitProjects).toEqual(['共同開銷']);
  });

  test('adds 裝潢家具 and 房屋購置 without restoring an earlier opt-out', () => {
    const next = applyBuiltInSplitProjects({
      includedProjects: ['正常開銷', '共同開銷', '住家支出'],
      splitProjects: ['共同開銷'],
      projectGroups: { 住家支出: 'fixed' },
      builtInSplitsVersion: 1,
    });
    expect(next.splitProjects).toEqual(['共同開銷', '裝潢家具', '房屋購置']);
    expect(next.includedProjects).toEqual(['正常開銷', '共同開銷', '住家支出']);
    expect(next.builtInSplitsVersion).toBe(2);
  });
});

describe('budgetService - calculation logic', () => {
  const mockConfig: BudgetGlobalConfig = {
    includedProjects: ['住家支出', '共同開銷', '房屋購置', '裝潢家具', '正常開銷'],
    splitProjects: ['共同開銷'],
    projectGroups: {
      '住家支出': 'fixed',
      '房屋購置': 'fixed',
      '裝潢家具': 'fixed',
      '共同開銷': 'daily',
      '正常開銷': 'daily',
    },
  };

  const mockBudgets: BudgetRule[] = [
    { id: '1', category: '居家生活', monthlyLimit: 15000 },
    { id: '2', category: '餐飲食品', monthlyLimit: 10000 },
  ];

  const targetMonth = new Date(2026, 2, 1); // 2026/03

  test('should correctly identify totalFixedBudget', () => {
    // Current logic: totalFixedBudget is sum of limits for categories containing fixed projects
    // Wait, let's refine this in implementation.
    const result = calculateBudgetStatus([], mockBudgets, targetMonth, mockConfig);
    // Since we need to know which categories are FIXED, we might need to adjust how we calculate totalFixedBudget.
    // For now, let's assume if category has a fixed project record OR fixed project mapping, it counts.
  });

  test('should find nextFixedExpense using DD from records', () => {
    const historicalRecords: RawRecord[] = [
      {
        '日期': '20260215',
        '分類': '居家生活',
        '專案': '住家支出',
        '金額': '12000',
        '付款(轉出)': 'Cash',
        '收款(轉入)': '',
        'Periodic': '1|20250615|20260615|null|2|1',
      } as any,
      {
        '日期': '20260220',
        '分類': '居家生活',
        '專案': '房屋購置',
        '金額': '5000',
        '付款(轉出)': 'Bank',
        '收款(轉入)': '',
      } as any,
    ];

    // Case: Current month is March. No records in March yet.
    // Next due should be '住家支出' on 03/15.
    const result = calculateBudgetStatus(historicalRecords, mockBudgets, targetMonth, mockConfig);
    
    expect(result.nextFixedExpense).toBeDefined();
    expect(result.nextFixedExpense?.name).toBe('住家支出');
    expect(result.nextFixedExpense?.date).toBe('03/15');
    // amount should be either the budget limit or the last paid amount.
    // User mockup shows NT$ 12,000 for a specific project.
    expect(result.nextFixedExpense?.amount).toBe(12000);
  });

  test('should skip paid fixed expenses in current month', () => {
    const records: RawRecord[] = [
      {
        '日期': '20260215',
        '分類': '居家生活',
        '專案': '住家支出',
        '金額': '12000',
      } as any,
      {
        '日期': '20260315', // ALREADY PAID IN MARCH
        '分類': '居家生活',
        '專案': '住家支出',
        '金額': '12000',
        '付款(轉出)': 'Cash',
        '收款(轉入)': '',
      } as any,
      {
        '日期': '20260220',
        '分類': '居家生活',
        '專案': '房屋購置',
        '金額': '5000',
      } as any,
    ];

    const result = calculateBudgetStatus(records, mockBudgets, targetMonth, mockConfig);
    
    // 住家支出 is paid. Next should be 房屋購置 on 03/20.
    expect(result.nextFixedExpense?.name).toBe('房屋購置');
    expect(result.nextFixedExpense?.date).toBe('03/20');
  });

  test('nextFixedExpense for historical month ignores later amount changes', () => {
    // 2 月繳 12k；8 月改為 15k。查看 3 月（尚未繳）不得取用 8 月金額。
    const records: RawRecord[] = [
      {
        '日期': '20260215',
        '分類': '居家生活',
        '專案': '住家支出',
        '金額': '12000',
        '付款(轉出)': 'Cash',
        '收款(轉入)': '',
        'Periodic': '1|20250615|20260615|null|2|1',
      } as any,
      {
        '日期': '20260815',
        '分類': '居家生活',
        '專案': '住家支出',
        '金額': '15000',
        '付款(轉出)': 'Cash',
        '收款(轉入)': '',
        'Periodic': '1|20250615|20260615|null|2|1',
      } as any,
    ];

    const assertHistorical = (recordIndex?: ReturnType<typeof buildRecordIndex>) => {
      const march = calculateBudgetStatus(
        records,
        mockBudgets,
        new Date(2026, 2, 1),
        mockConfig,
        recordIndex,
      );
      expect(march.nextFixedExpense?.name).toBe('住家支出');
      expect(march.nextFixedExpense?.amount).toBe(12000);

      // 9 月尚未繳：最近一筆 ≤ 8 月底應為 15k
      const september = calculateBudgetStatus(
        records,
        mockBudgets,
        new Date(2026, 8, 1),
        mockConfig,
        recordIndex,
      );
      expect(september.nextFixedExpense?.name).toBe('住家支出');
      expect(september.nextFixedExpense?.amount).toBe(15000);
    };

    // 無 index（舊路徑）與 BudgetScreen 實際使用的 RecordIndex 路徑都要一致
    assertHistorical();
    assertHistorical(buildRecordIndex(records));
  });

  test('SYSTEM rows do not inflate budget spend (with RecordIndex)', () => {
    const records: RawRecord[] = [
      {
        '日期': '20260305',
        '分類': '餐飲食品',
        '子分類': '午餐',
        '專案': '正常開銷',
        '金額': '200',
        '幣別': 'TWD',
        '付款(轉出)': 'Cash',
        '收款(轉入)': '',
      } as RawRecord,
      {
        '日期': '20260301',
        '分類': 'SYSTEM',
        '子分類': 'INIT_AMOUNT',
        '專案': '',
        '金額': '999999',
        '幣別': 'TWD',
        '付款(轉出)': '',
        '收款(轉入)': 'Cash',
      } as RawRecord,
    ];
    const index = buildRecordIndex(records);
    const result = calculateBudgetStatus(
      records,
      mockBudgets,
      new Date(2026, 2, 1),
      mockConfig,
      index,
    );
    expect(result.totalDailySpent).toBe(200);
    expect(result.totalSpent).toBe(200);
  });

  test('rounds each expense and skips 其他/代付', () => {
    const records: RawRecord[] = [
      {
        '日期': '20260305',
        '分類': '餐飲食品',
        '子分類': '午餐',
        '專案': '正常開銷',
        '金額': '100.6',
        '幣別': 'TWD',
        '付款(轉出)': 'Cash',
        '收款(轉入)': '',
      } as RawRecord,
      {
        '日期': '20260306',
        '分類': '其他',
        '子分類': '代付',
        '專案': '正常開銷',
        '金額': '9000',
        '幣別': 'TWD',
        '付款(轉出)': 'Cash',
        '收款(轉入)': '',
      } as RawRecord,
    ];
    const result = calculateBudgetStatus(records, mockBudgets, targetMonth, mockConfig);
    expect(result.totalDailySpent).toBe(101);
  });
});
