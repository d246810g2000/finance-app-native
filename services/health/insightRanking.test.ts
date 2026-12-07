import { insightDedupeKey, rankInsights } from './insightRanking';
import type { HealthInsight } from './financialHealthTypes';

function insight(partial: Partial<HealthInsight> & Pick<HealthInsight, 'id' | 'kind'>): HealthInsight {
  return {
    severity: 'warning',
    title: partial.id,
    detail: '',
    ...partial,
  };
}

describe('insightRanking', () => {
  it('does not collapse distinct cashflow insights without subjectKey', () => {
    const ranked = rankInsights([
      insight({ id: 'low-living-surplus', kind: 'cashflow', severity: 'warning' }),
      insight({ id: 'expense-gt-income', kind: 'cashflow', severity: 'danger' }),
      insight({ id: 'neg-cashflow-2m', kind: 'cashflow', severity: 'danger' }),
    ]);
    expect(ranked).toHaveLength(3);
    expect(insightDedupeKey(ranked[0])).toContain('expense-gt-income');
  });

  it('dedupes same kind+subjectKey keeping higher severity', () => {
    const ranked = rankInsights([
      insight({
        id: 'merchant-trend-a',
        kind: 'merchant_trend',
        subjectKey: '外送',
        severity: 'warning',
        impactAmount: 100,
      }),
      insight({
        id: 'merchant-freq-a',
        kind: 'merchant_trend',
        subjectKey: '外送',
        severity: 'danger',
        impactAmount: 50,
      }),
    ]);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].severity).toBe('danger');
  });

  it('dedupes same severity and impact by larger |deltaPct|', () => {
    const ranked = rankInsights([
      insight({
        id: 'a',
        kind: 'merchant_trend',
        subjectKey: '店A',
        severity: 'warning',
        impactAmount: 100,
        deltaPct: 0.2,
      }),
      insight({
        id: 'b',
        kind: 'merchant_trend',
        subjectKey: '店A',
        severity: 'warning',
        impactAmount: 100,
        deltaPct: 0.5,
      }),
    ]);
    expect(ranked).toHaveLength(1);
    expect(ranked[0].id).toBe('b');
  });
});
