import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';

const FILE_NAME = 'project_prefs.json';

export type ProjectPrefs = {
  /** 專案列表預設排除旅遊專案 */
  globalExcludeTravel: boolean;
};

const DEFAULT_PREFS: ProjectPrefs = {
  globalExcludeTravel: false,
};

export async function loadProjectPrefs(): Promise<ProjectPrefs> {
  try {
    const parsed = await readStoredJson<Partial<ProjectPrefs>>(FILE_NAME);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFS };
    return {
      globalExcludeTravel: Boolean(parsed.globalExcludeTravel),
    };
  } catch (error) {
    console.error('Failed to load project prefs', error);
    return { ...DEFAULT_PREFS };
  }
}

export async function saveProjectPrefs(prefs: ProjectPrefs): Promise<void> {
  await writeStoredJson(FILE_NAME, {
    globalExcludeTravel: Boolean(prefs.globalExcludeTravel),
  });
}

export async function saveGlobalExcludeTravel(value: boolean): Promise<void> {
  const current = await loadProjectPrefs();
  await saveProjectPrefs({ ...current, globalExcludeTravel: value });
}
