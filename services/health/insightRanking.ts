import type { HealthInsight } from './financialHealthTypes';

const SEVERITY_RANK: Record<HealthInsight['severity'], number> = {
  danger: 0,
  warning: 1,
  info: 2,
};

export function insightDedupeKey(insight: HealthInsight): string {
  return insight.subjectKey
    ? `${insight.kind}:${insight.subjectKey}`
    : `${insight.kind}:${insight.id}`;
}

/** severity → impact → |deltaPct| → id；同 dedupeKey 留較嚴重／影響較大者。 */
export function rankInsights(insights: HealthInsight[], limit = 12): HealthInsight[] {
  const best = new Map<string, HealthInsight>();
  for (const insight of insights) {
    const key = insightDedupeKey(insight);
    const prev = best.get(key);
    if (!prev) {
      best.set(key, insight);
      continue;
    }
    const sameSeverity =
      SEVERITY_RANK[insight.severity] === SEVERITY_RANK[prev.severity];
    const better =
      SEVERITY_RANK[insight.severity] < SEVERITY_RANK[prev.severity] ||
      (sameSeverity && (insight.impactAmount ?? 0) > (prev.impactAmount ?? 0)) ||
      (sameSeverity &&
        (insight.impactAmount ?? 0) === (prev.impactAmount ?? 0) &&
        Math.abs(insight.deltaPct ?? 0) > Math.abs(prev.deltaPct ?? 0));
    if (better) best.set(key, insight);
  }

  return [...best.values()]
    .sort((a, b) => {
      const s = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      if (s !== 0) return s;
      const impact = (b.impactAmount ?? 0) - (a.impactAmount ?? 0);
      if (impact !== 0) return impact;
      const da = Math.abs(a.deltaPct ?? 0);
      const db = Math.abs(b.deltaPct ?? 0);
      if (db !== da) return db - da;
      return a.id.localeCompare(b.id);
    })
    .slice(0, limit);
}
