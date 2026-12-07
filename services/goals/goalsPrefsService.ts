import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';
import { isValidGoalDateYmd } from './goalsService';
import type { FinancialGoal, FinancialGoalKind, FinancialGoalsState } from './goalsTypes';

const FILE_NAME = 'financial_goals.json';

const KINDS: ReadonlySet<FinancialGoalKind> = new Set([
  'emergency',
  'travel',
  'annual_savings',
  'purchase',
  'investment',
  'custom',
]);

function sanitizeGoal(raw: Partial<FinancialGoal> | null | undefined): FinancialGoal | null {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  const kind = raw.kind;
  const name = String(raw.name || '').trim();
  const targetAmount = Number(raw.targetAmount);
  const currentAmount = Number(raw.currentAmount);
  if (!id || !name || !KINDS.has(kind as FinancialGoalKind)) return null;
  if (!Number.isFinite(targetAmount) || targetAmount <= 0) return null;
  if (!Number.isFinite(currentAmount) || currentAmount < 0) return null;
  const rawYmd = raw.targetDateYmd
    ? String(raw.targetDateYmd).replace(/\D/g, '').slice(0, 8)
    : null;
  const targetDateYmd = rawYmd && isValidGoalDateYmd(rawYmd) ? rawYmd : null;
  return {
    id,
    kind: kind as FinancialGoalKind,
    name,
    targetAmount: Math.round(targetAmount),
    targetDateYmd,
    currentAmount: Math.round(currentAmount),
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

function sanitize(state: Partial<FinancialGoalsState> | null | undefined): FinancialGoalsState {
  const goals = Array.isArray(state?.goals)
    ? state!.goals.map(sanitizeGoal).filter((g): g is FinancialGoal => Boolean(g))
    : [];
  return { goals };
}

export async function loadFinancialGoals(): Promise<FinancialGoalsState> {
  try {
    return sanitize(await readStoredJson<Partial<FinancialGoalsState>>(FILE_NAME));
  } catch (error) {
    console.error('Failed to load financial goals', error);
    return { goals: [] };
  }
}

export async function saveFinancialGoals(state: FinancialGoalsState): Promise<void> {
  await writeStoredJson(FILE_NAME, sanitize(state));
}
