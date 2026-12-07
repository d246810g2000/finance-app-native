import { averageClosedMonthIncomeExpense } from './closedMonthAverages';
import type { RawRecord } from '../../types';

const base = {
  時間: '1200',
  子分類: '',
  幣別: 'TWD',
  '商家(公司)': '',
  備註: '',
  專案: '正常開銷',
};

function income(date: string, amount: string): RawRecord {
  return {
    ...base,
    日期: date,
    分類: '薪資',
    '付款(轉出)': '',
    '收款(轉入)': '將來銀行',
    金額: amount,
  } as RawRecord;
}

function expense(date: string, amount: string): RawRecord {
  return {
    ...base,
    日期: date,
    分類: '餐飲',
    '付款(轉出)': '現金',
    '收款(轉入)': '',
    金額: amount,
  } as RawRecord;
}

describe('closedMonthAverages', () => {
  it('averages fully closed months and ignores the open current month', () => {
    const records = [
      income('2026/12/01', '90000'),
      expense('2026/12/02', '1000'),
      income('2026/11/01', '60000'),
      expense('2026/11/10', '20000'),
      income('2026/10/01', '60000'),
      expense('2026/10/10', '20000'),
      income('2026/09/01', '60000'),
      expense('2026/09/10', '20000'),
      income('2026/08/01', '60000'),
      expense('2026/08/10', '20000'),
      income('2026/07/01', '60000'),
      expense('2026/07/10', '20000'),
      income('2026/06/01', '60000'),
      expense('2026/06/10', '20000'),
    ];
    const result = averageClosedMonthIncomeExpense({
      records,
      asOf: new Date(2026, 11, 7),
      months: 6,
    });
    expect(result.sampleMonths).toBe(6);
    expect(result.monthKeys[0]).toBe('2026-11');
    expect(result.avgIncome).toBe(60000);
    expect(result.avgExpense).toBe(20000);
  });

  it('does not treat empty months as zero income in the average', () => {
    const records = [
      income('2026/11/01', '90000'),
      expense('2026/11/10', '30000'),
      income('2026/10/01', '90000'),
      expense('2026/10/10', '30000'),
      // 9～6 月無資料；若誤用固定 6 作分母會把平均壓成 30000
    ];
    const result = averageClosedMonthIncomeExpense({
      records,
      asOf: new Date(2026, 11, 7),
      months: 6,
    });
    expect(result.sampleMonths).toBe(2);
    expect(result.avgIncome).toBe(90000);
    expect(result.avgExpense).toBe(30000);
  });
});
