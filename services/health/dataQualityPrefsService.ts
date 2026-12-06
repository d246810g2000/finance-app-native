import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';

const FILE_NAME = 'data_quality_prefs.json';

export type DataQualityReviewStatus = 'open' | 'reviewed' | 'ignored';

export type DataQualityItemPref = {
  status: DataQualityReviewStatus;
  updatedAt: string;
};

export type DataQualityPrefs = {
  byId: Record<string, DataQualityItemPref>;
};

const VALID: ReadonlySet<DataQualityReviewStatus> = new Set(['open', 'reviewed', 'ignored']);

function sanitize(parsed: Partial<DataQualityPrefs> | null | undefined): DataQualityPrefs {
  const byId: Record<string, DataQualityItemPref> = {};
  const raw = parsed?.byId;
  if (raw && typeof raw === 'object') {
    for (const [id, value] of Object.entries(raw)) {
      if (!id || !value || typeof value !== 'object') continue;
      if (!VALID.has(value.status)) continue;
      byId[id] = {
        status: value.status,
        updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : new Date().toISOString(),
      };
    }
  }
  return { byId };
}

export async function loadDataQualityPrefs(): Promise<DataQualityPrefs> {
  try {
    return sanitize(await readStoredJson<Partial<DataQualityPrefs>>(FILE_NAME));
  } catch (error) {
    console.error('Failed to load data quality prefs', error);
    return { byId: {} };
  }
}

export async function saveDataQualityPrefs(prefs: DataQualityPrefs): Promise<void> {
  await writeStoredJson(FILE_NAME, sanitize(prefs));
}

export async function setDataQualityItemStatus(
  itemId: string,
  status: DataQualityReviewStatus,
): Promise<DataQualityPrefs> {
  const current = await loadDataQualityPrefs();
  const next: DataQualityPrefs = {
    byId: {
      ...current.byId,
      [itemId]: { status, updatedAt: new Date().toISOString() },
    },
  };
  await saveDataQualityPrefs(next);
  return next;
}
