import { buildMetricExplanation, scoreKeyToExplainKind } from './metricExplain';
import { HEALTH_SCORE_WEIGHTS } from './financialHealthTypes';

const ctx = {
  targetMonth: new Date(2026, 5, 1),
  asOf: new Date(2026, 5, 15),
  scopeLabel: '個人',
  breakdown: {
    livingSurplus: 18,
    stability: 20,
    spendControl: 16,
    housingBurden: 12,
    investmentHabit: 10,
  },
  score: 76,
  kpi: { income: 80_000, expense: 50_000, net: 30_000 },
  cashFlowSplit: {
    livingIncome: 80_000,
    livingExpense: 45_000,
    livingNet: 35_000,
    investmentIncome: 0,
    investmentExpense: 5_000,
    investmentNet: -5_000,
  },
  savingsAverageRate: 22.5,
  avgDailyExpense: 3_000,
  txnCount: 42,
  sourceCounts: {
    kpiIncome: 5,
    scoreLivingSurplus: 12,
  },
};

describe('metricExplain', () => {
  it('marks open month as MTD in period label', () => {
    const explain = buildMetricExplanation('kpiNet', ctx);
    expect(explain.periodLabel).toContain('2026-06');
    expect(explain.periodLabel).toContain('MTD');
    expect(explain.scopeLabel).toBe('個人');
    expect(explain.hasDrilldown).toBe(true);
  });

  it('explains score dimensions with weights', () => {
    const explain = buildMetricExplanation('scoreLivingSurplus', ctx);
    expect(explain.displayValue).toBe(`18/${HEALTH_SCORE_WEIGHTS.livingSurplus}`);
    expect(explain.formula).toContain('生活收入');
    expect(explain.sourceCount).toBe(12);
    expect(explain.exclusions.some((line) => line.includes('投資'))).toBe(true);
  });

  it('savings rate has no drilldown and uses 12-month period', () => {
    const explain = buildMetricExplanation('savingsRate', ctx);
    expect(explain.hasDrilldown).toBe(false);
    expect(explain.periodLabel).toContain('12');
    expect(explain.displayValue).toBe('22.5%');
  });

  it('maps score keys', () => {
    expect(scoreKeyToExplainKind('housingBurden')).toBe('scoreHousingBurden');
  });

  it('distinguishes missing sourceCount (null) from zero', () => {
    const total = buildMetricExplanation('scoreTotal', ctx);
    expect(total.sourceCount).toBeNull();

    const zero = buildMetricExplanation('kpiExpense', {
      ...ctx,
      sourceCounts: { kpiExpense: 0 },
    });
    expect(zero.sourceCount).toBe(0);
  });
});
