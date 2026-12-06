import { loadProjectPrefs, saveProjectPrefs, saveGlobalExcludeTravel } from './projectPrefsService';

jest.mock('../persistence/jsonFileStore', () => {
  let store: Record<string, unknown> = {};
  return {
    readStoredJson: jest.fn(async (file: string) => store[file]),
    writeStoredJson: jest.fn(async (file: string, value: unknown) => {
      store[file] = value;
    }),
    __reset: () => {
      store = {};
    },
  };
});

const storeMock = jest.requireMock('../persistence/jsonFileStore') as {
  __reset: () => void;
};

describe('projectPrefsService', () => {
  beforeEach(() => {
    storeMock.__reset();
  });

  it('defaults globalExcludeTravel to false', async () => {
    await expect(loadProjectPrefs()).resolves.toEqual({ globalExcludeTravel: false });
  });

  it('persists exclude-travel flag', async () => {
    await saveGlobalExcludeTravel(true);
    await expect(loadProjectPrefs()).resolves.toEqual({ globalExcludeTravel: true });
    await saveProjectPrefs({ globalExcludeTravel: false });
    await expect(loadProjectPrefs()).resolves.toEqual({ globalExcludeTravel: false });
  });
});
