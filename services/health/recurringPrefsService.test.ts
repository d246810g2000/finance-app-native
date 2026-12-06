import {
  loadRecurringPrefs,
  saveRecurringPrefs,
  setRecurringChargeStatus,
} from './recurringPrefsService';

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

describe('recurringPrefsService', () => {
  beforeEach(() => storeMock.__reset());

  it('defaults to empty byId', async () => {
    await expect(loadRecurringPrefs()).resolves.toEqual({ byId: {} });
  });

  it('persists status updates', async () => {
    const next = await setRecurringChargeStatus('charge-1', 'ignored');
    expect(next.byId['charge-1'].status).toBe('ignored');
    await expect(loadRecurringPrefs()).resolves.toEqual(next);
    await saveRecurringPrefs({ byId: {} });
    await expect(loadRecurringPrefs()).resolves.toEqual({ byId: {} });
  });

  it('drops invalid statuses when loading', async () => {
    await saveRecurringPrefs({
      byId: {
        ok: { status: 'confirmed', updatedAt: '2026-01-01T00:00:00.000Z' },
        bad: { status: 'nope' as never, updatedAt: '2026-01-01T00:00:00.000Z' },
      },
    });
    const loaded = await loadRecurringPrefs();
    expect(loaded.byId.ok.status).toBe('confirmed');
    expect(loaded.byId.bad).toBeUndefined();
  });
});
