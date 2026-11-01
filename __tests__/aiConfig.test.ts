import {
  AI_MODEL_OPTIONS,
  DEFAULT_AI_MODEL,
  GROQ_BASE_URL,
  getAiModelOption,
  maskApiKey,
  resolveAiConfig,
} from '../services/ai/aiConfig';

const ENV_KEY = 'EXPO_PUBLIC_GROQ_API_KEY';
const ENV_MODEL = 'EXPO_PUBLIC_GROQ_MODEL';

describe('aiConfig', () => {
  let savedKey: string | undefined;
  let savedModel: string | undefined;

  beforeEach(() => {
    savedKey = process.env[ENV_KEY];
    savedModel = process.env[ENV_MODEL];
    delete process.env[ENV_KEY];
    delete process.env[ENV_MODEL];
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
      const config = require('../services/ai/aiConfig') as typeof import('../services/ai/aiConfig');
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
      const config = require('../services/ai/aiConfig') as typeof import('../services/ai/aiConfig');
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
});
