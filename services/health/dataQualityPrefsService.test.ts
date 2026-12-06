import {
  loadDataQualityPrefs,
  saveDataQualityPrefs,
  setDataQualityItemStatus,
} from './dataQualityPrefsService';

jest.mock('../persistence/jsonFileStore', () => {
  let store: Record<string, unknown> = {};
  return {
    readStoredJson: async (name: string) => store[name] ?? null,
    writeStoredJson: async (name: string, value: unknown) => {
      store[name] = value;
    },
    __reset: () => {
      store = {};
    },
  };
});

const storeMock = jest.requireMock('../persistence/jsonFileStore') as { __reset: () => void };

describe('dataQualityPrefsService', () => {
  beforeEach(() => storeMock.__reset());

  it('persists review status', async () => {
    const next = await setDataQualityItemStatus('dup:x', 'reviewed');
    expect(next.byId['dup:x'].status).toBe('reviewed');
    await expect(loadDataQualityPrefs()).resolves.toEqual(next);
    await saveDataQualityPrefs({ byId: {} });
    await expect(loadDataQualityPrefs()).resolves.toEqual({ byId: {} });
  });
});
