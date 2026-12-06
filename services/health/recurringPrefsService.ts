import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';

const FILE_NAME = 'recurring_prefs.json';

export type RecurringManageStatus = 'confirmed' | 'pending' | 'ignored' | 'stopped';

export type RecurringChargePref = {
  status: RecurringManageStatus;
  updatedAt: string;
};

export type RecurringPrefs = {
  byId: Record<string, RecurringChargePref>;
};

const DEFAULT_PREFS: RecurringPrefs = { byId: {} };

const VALID: ReadonlySet<RecurringManageStatus> = new Set([
  'confirmed',
  'pending',
  'ignored',
  'stopped',
]);

function sanitize(parsed: Partial<RecurringPrefs> | null | undefined): RecurringPrefs {
  const byId: Record<string, RecurringChargePref> = {};
  const raw = parsed?.byId;
  if (raw && typeof raw === 'object') {
    for (const [id, value] of Object.entries(raw)) {
      if (!id || !value || typeof value !== 'object') continue;
      const status = value.status;
      if (!VALID.has(status)) continue;
      byId[id] = {
        status,
        updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
      };
    }
  }
  return { byId };
}

export async function loadRecurringPrefs(): Promise<RecurringPrefs> {
  try {
    const parsed = await readStoredJson<Partial<RecurringPrefs>>(FILE_NAME);
    return sanitize(parsed);
  } catch (error) {
    console.error('Failed to load recurring prefs', error);
    return { ...DEFAULT_PREFS, byId: {} };
  }
}

export async function saveRecurringPrefs(prefs: RecurringPrefs): Promise<void> {
  await writeStoredJson(FILE_NAME, sanitize(prefs));
}

export async function setRecurringChargeStatus(
  chargeId: string,
  status: RecurringManageStatus,
): Promise<RecurringPrefs> {
  const current = await loadRecurringPrefs();
  const next: RecurringPrefs = {
    byId: {
      ...current.byId,
      [chargeId]: {
        status,
        updatedAt: new Date().toISOString(),
      },
    },
  };
  await saveRecurringPrefs(next);
  return next;
}
