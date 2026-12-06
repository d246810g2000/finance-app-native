import {
  AI_MODEL_OPTIONS,
  DEFAULT_AI_MODEL,
  GROQ_BASE_URL,
  getAiModelOption,
  maskApiKey,
  resolveAiConfig,
  loadAiConfig,
  saveAiSettings,
} from './aiConfig';

jest.mock('expo-secure-store', () => {
  const mem = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (key: string) => mem.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      mem.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      mem.delete(key);
    }),
    __reset: () => mem.clear(),
  };
});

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

jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
}));

const ENV_KEY = 'EXPO_PUBLIC_GROQ_API_KEY';
const ENV_MODEL = 'EXPO_PUBLIC_GROQ_MODEL';
const secureMock = jest.requireMock('expo-secure-store') as { __reset: () => void };
const jsonMock = jest.requireMock('../persistence/jsonFileStore') as { __reset: () => void };

describe('aiConfig', () => {
  let savedKey: string | undefined;
  let savedModel: string | undefined;

  beforeEach(() => {
    savedKey = process.env[ENV_KEY];
    savedModel = process.env[ENV_MODEL];
    delete process.env[ENV_KEY];
    delete process.env[ENV_MODEL];
    secureMock.__reset();
    jsonMock.__reset();
  });

  afterEach(() => {
    if (savedKey === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = savedKey;
    if (savedModel === undefined) delete process.env[ENV_MODEL];
    else process.env[ENV_MODEL] = savedModel;
  });

  it('falls back to the default free model and Groq base URL', () => {
    jest.isolateModules(() => {
      // 重新載入，讓模組層的 process.env 快照看到剛清空的值。
      const config = require('./aiConfig') as typeof import('./aiConfig');
      const resolved = config.resolveAiConfig();
      expect(resolved.baseUrl).toBe(config.GROQ_BASE_URL);
      expect(resolved.model).toBe(config.DEFAULT_AI_MODEL);
      expect(resolved.apiKey).toBe('');
      expect(resolved.source).toBe('missing');
      expect(config.AI_MODEL_OPTIONS[0].id).toBe(config.DEFAULT_AI_MODEL);
    });
    expect(GROQ_BASE_URL).toContain('api.groq.com');
    expect(AI_MODEL_OPTIONS[0].id).toBe(DEFAULT_AI_MODEL);
  });

  it('reads the key and model from EXPO_PUBLIC_* when nothing is saved', () => {
    process.env[ENV_KEY] = '  gsk_env_key  ';
    process.env[ENV_MODEL] = 'openai/gpt-oss-20b';

    jest.isolateModules(() => {
      const config = require('./aiConfig') as typeof import('./aiConfig');
      const resolved = config.resolveAiConfig();
      expect(resolved.apiKey).toBe('gsk_env_key');
      expect(resolved.model).toBe('openai/gpt-oss-20b');
      expect(resolved.source).toBe('env');
    });
  });

  it('prefers saved settings and trims the key', () => {
    const config = resolveAiConfig({
      apiKey: '  gsk_saved_key  ',
      model: 'openai/gpt-oss-20b',
    });
    expect(config.apiKey).toBe('gsk_saved_key');
    expect(config.model).toBe('openai/gpt-oss-20b');
    expect(config.source).toBe('saved');
  });

  it('uses a compact prompt and lower output budget for Qwen', () => {
    const qwen = getAiModelOption('qwen/qwen3.8-27b');
    expect(qwen.contextProfile).toBe('compact');
    expect(qwen.maxOutputTokens).toBeLessThanOrEqual(800);
    expect(qwen.inputTokenLimit).toBe(7000);

    const fallback = getAiModelOption('unknown/model');
    expect(fallback.id).toBe(DEFAULT_AI_MODEL);
    expect(fallback.contextProfile).toBe('full');
  });

  it('masks keys for display', () => {
    expect(maskApiKey('')).toBe('未設定');
    expect(maskApiKey('gsk_ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890'))
      .toBe('gsk_ABC…7890');
    expect(maskApiKey('short')).toBe('sho…');
  });

  it('stores API key in SecureStore and model in json', async () => {
    await saveAiSettings({ apiKey: 'gsk_secure_test', model: 'openai/gpt-oss-20b' });
    const loaded = await loadAiConfig();
    expect(loaded.apiKey).toBe('gsk_secure_test');
    expect(loaded.model).toBe('openai/gpt-oss-20b');
    expect(loaded.source).toBe('saved');
    const file = await jsonMock.readStoredJson('ai_config.json');
    expect(file).toEqual({ model: 'openai/gpt-oss-20b' });
  });

  it('migrates legacy json apiKey into SecureStore', async () => {
    await jsonMock.writeStoredJson('ai_config.json', {
      apiKey: 'gsk_legacy',
      model: 'openai/gpt-oss-20b',
    });
    const loaded = await loadAiConfig();
    expect(loaded.apiKey).toBe('gsk_legacy');
    const again = await loadAiConfig();
    expect(again.apiKey).toBe('gsk_legacy');
    const file = await jsonMock.readStoredJson('ai_config.json');
    expect((file as { apiKey?: string }).apiKey).toBeUndefined();
  });
});
