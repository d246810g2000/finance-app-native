/**
 * 六個月假設制現金流：歷史日常均＋已確認固定支出。
 * 不做投資報酬／不改帳本；明確標示假設數字。
 */

export type CashflowMonthRow = {
  /** YYYY-MM */
  label: string;
  year: number;
  month: number;
  projectedIncome: number;
  projectedFixedExpense: number;
  projectedVariableExpense: number;
  projectedExpense: number;
  net: number;
  endBalance: number;
};

export type CashflowForecastAssumptions = {
  startingBalance: number;
  avgMonthlyIncome: number;
  avgMonthlyVariableExpense: number;
  confirmedFixedMonthly: number;
  /** 用來算日常均的閉合月數 */
  sampleMonths: number;
  /** 例如 2026-06～2026-11 */
  sampleRangeLabel?: string;
  scopeLabel?: string;
};

export type CashflowForecast = {
  assumptions: CashflowForecastAssumptions;
  months: CashflowMonthRow[];
};

export type BuildCashflowForecastInput = {
  startingBalance: number;
  asOf: Date;
  months?: number;
  /** 近 N 個閉合月的平均收入（TWD、家庭總額口徑由呼叫端決定） */
  avgMonthlyIncome: number;
  /** 近 N 個閉合月的平均「非固定」支出 */
  avgMonthlyVariableExpense: number;
  /** 已確認固定支出月化合計 */
  confirmedFixedMonthly: number;
  sampleMonths: number;
  sampleRangeLabel?: string;
  scopeLabel?: string;
};

function monthLabel(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function buildCashflowForecast(input: BuildCashflowForecastInput): CashflowForecast {
  const horizon = Math.max(1, Math.min(12, input.months ?? 6));
  const income = Math.max(0, Math.round(input.avgMonthlyIncome));
  const variable = Math.max(0, Math.round(input.avgMonthlyVariableExpense));
  const fixed = Math.max(0, Math.round(input.confirmedFixedMonthly));
  const rows: CashflowMonthRow[] = [];
  let balance = Math.round(input.startingBalance);

  let y = input.asOf.getFullYear();
  let m = input.asOf.getMonth() + 1; // 1–12；從「下一個月」開始
  for (let i = 0; i < horizon; i += 1) {
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    const expense = variable + fixed;
    const net = income - expense;
    balance += net;
    rows.push({
      label: monthLabel(y, m),
      year: y,
      month: m,
      projectedIncome: income,
      projectedFixedExpense: fixed,
      projectedVariableExpense: variable,
      projectedExpense: expense,
      net,
      endBalance: balance,
    });
  }

  return {
    assumptions: {
      startingBalance: Math.round(input.startingBalance),
      avgMonthlyIncome: income,
      avgMonthlyVariableExpense: variable,
      confirmedFixedMonthly: fixed,
      sampleMonths: Math.max(0, Math.round(input.sampleMonths)),
      sampleRangeLabel: input.sampleRangeLabel,
      scopeLabel: input.scopeLabel,
    },
    months: rows,
  };
}

/**
 * 從歷史期別推日常均：收入／支出減去固定月化後的變動支出（下限 0）。
 */
export function deriveVariableExpenseAverage(
  avgMonthlyExpense: number,
  confirmedFixedMonthly: number,
): number {
  return Math.max(0, Math.round(avgMonthlyExpense) - Math.max(0, Math.round(confirmedFixedMonthly)));
}
