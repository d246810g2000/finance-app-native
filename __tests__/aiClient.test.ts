import {
  AiRequestError,
  callGroqChat,
  describeAiError,
} from '../services/ai/aiClient';

interface FakeResponseInit {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
  jsonThrows?: boolean;
}

function fakeResponse({
  status = 200,
  body = {},
  headers = {},
  jsonThrows = false,
}: FakeResponseInit): Response {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => lower[name.toLowerCase()] ?? null,
    },
    json: async () => {
      if (jsonThrows) throw new Error('invalid json');
      return body;
    },
  } as unknown as Response;
}

const baseRequest = {
  apiKey: 'gsk_test_key_123456',
  model: 'openai/gpt-oss-120b',
  messages: [{ role: 'user' as const, content: '測試' }],
};

describe('callGroqChat', () => {
  it('returns content and ignores reasoning', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({
      body: {
        choices: [{
          message: {
            content: '  這是回答  ',
            reasoning: '這是模型內心話，不該顯示',
          },
        }],
      },
    })) as unknown as typeof fetch;

    const answer = await callGroqChat({ ...baseRequest, fetchImpl });

    expect(answer).toBe('這是回答');
    expect(answer).not.toContain('內心話');
  });

  it('sends the key, model and messages to the Groq endpoint', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({
      body: { choices: [{ message: { content: 'ok' } }] },
    })) as unknown as typeof fetch;

    await callGroqChat({ ...baseRequest, fetchImpl });

    const [url, init] = (fetchImpl as jest.Mock).mock.calls[0];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer gsk_test_key_123456');
    const body = JSON.parse(init.body);
    expect(body.model).toBe('openai/gpt-oss-120b');
    expect(body.messages).toEqual([{ role: 'user', content: '測試' }]);
    expect(body.stream).toBe(false);
  });

  it('throws missing-key without calling fetch', async () => {
    const fetchImpl = jest.fn() as unknown as typeof fetch;
    await expect(callGroqChat({
      ...baseRequest,
      apiKey: '   ',
      fetchImpl,
    })).rejects.toMatchObject({ code: 'missing-key' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'unauthorized'],
    [403, 'unauthorized'],
    [404, 'not-found'],
    [400, 'bad-request'],
    [413, 'too-large'],
    [500, 'server'],
    [503, 'server'],
  ])('maps HTTP %s to %s', async (status, code) => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({
      status,
      body: { error: { message: 'API 錯誤細節' } },
    })) as unknown as typeof fetch;

    await expect(callGroqChat({ ...baseRequest, fetchImpl }))
      .rejects.toMatchObject({ code, status });
  });

  it('treats a token-per-minute rejection as too-large', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({
      status: 400,
      body: {
        error: {
          message: 'Request too large for model `qwen/qwen3.8-27b` on input tokens per minute',
        },
      },
    })) as unknown as typeof fetch;

    await expect(callGroqChat({ ...baseRequest, fetchImpl }))
      .rejects.toMatchObject({ code: 'too-large', status: 400 });
  });

  it('keeps retry-after seconds for 429', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({
      status: 429,
      headers: { 'Retry-After': '12' },
      body: { error: { message: 'rate limited' } },
    })) as unknown as typeof fetch;

    try {
      await callGroqChat({ ...baseRequest, fetchImpl });
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(AiRequestError);
      expect((error as AiRequestError).code).toBe('rate-limit');
      expect((error as AiRequestError).retryAfterSeconds).toBe(12);
      expect(describeAiError(error)).toContain('12 秒');
    }
  });

  it('rejects an empty completion', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({
      body: { choices: [{ message: { content: '   ', reasoning: '只有推理' } }] },
    })) as unknown as typeof fetch;

    await expect(callGroqChat({ ...baseRequest, fetchImpl }))
      .rejects.toMatchObject({ code: 'bad-response' });
  });

  it('rejects malformed JSON', async () => {
    const fetchImpl = jest.fn().mockResolvedValue(fakeResponse({
      jsonThrows: true,
    })) as unknown as typeof fetch;

    await expect(callGroqChat({ ...baseRequest, fetchImpl }))
      .rejects.toMatchObject({ code: 'bad-response' });
  });

  it('maps network failures', async () => {
    const fetchImpl = jest.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;

    await expect(callGroqChat({ ...baseRequest, fetchImpl }))
      .rejects.toMatchObject({ code: 'network' });
  });

  it('times out a hanging request', async () => {
    const fetchImpl = jest.fn().mockImplementation((_url, init: RequestInit) => (
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })
    )) as unknown as typeof fetch;

    await expect(callGroqChat({
      ...baseRequest,
      timeoutMs: 10,
      fetchImpl,
    })).rejects.toMatchObject({ code: 'timeout' });
  });
});

describe('describeAiError', () => {
  it('uses the readable label for known errors', () => {
    expect(describeAiError(new AiRequestError('unauthorized'))).toContain('金鑰無效');
    expect(describeAiError(new AiRequestError('network'))).toContain('無法連上 Groq');
  });

  it('explains how to recover from a too-large request', () => {
    const message = describeAiError(new AiRequestError('too-large', { retryAfterSeconds: 4 }));
    expect(message).toContain('GPT-OSS 120B');
    expect(message).toContain('4 秒');
  });

  it('falls back to the error message', () => {
    expect(describeAiError(new Error('自訂錯誤'))).toBe('自訂錯誤');
    expect(describeAiError('字串錯誤')).toContain('未知錯誤');
  });
});
