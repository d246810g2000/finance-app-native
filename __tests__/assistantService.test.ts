import type { RawRecord } from '../types';
import { buildRecordIndex } from '../services/core/recordIndex';
import { buildAssistantContext, type AssistantContext } from '../services/ai/aiContext';
import {
  ASSISTANT_MAX_HISTORY_MESSAGES,
  ASSISTANT_SUGGESTED_QUESTIONS,
  askAssistant,
  buildAssistantMessages,
  buildAssistantSystemPrompt,
} from '../services/ai/assistantService';
import type { AiConfig } from '../services/ai/aiConfig';
import type { ChatMessage } from '../services/ai/aiClient';

const record: RawRecord = {
  id: 'income-1',
  '日期': '2026/01/05',
  '時間': '0900',
  '分類': '薪資',
  '子分類': '月薪',
  '收款(轉入)': '銀行A',
  '付款(轉出)': '',
  '金額': '60000',
  '幣別': 'TWD',
  '商家(公司)': '公司',
  '專案': '',
  '備註': '不該出現在提示裡的備註',
} as RawRecord;

function makeContext(): AssistantContext {
  return buildAssistantContext({
    index: buildRecordIndex([record]),
    today: new Date(2026, 1, 15),
  });
}

const config: AiConfig = {
  apiKey: 'gsk_test_key_123456',
  model: 'openai/gpt-oss-120b',
  baseUrl: 'https://api.groq.com/openai/v1',
  source: 'saved',
};

describe('assistantService', () => {
  it('offers suggested questions', () => {
    expect(ASSISTANT_SUGGESTED_QUESTIONS.length).toBeGreaterThanOrEqual(4);
    for (const question of ASSISTANT_SUGGESTED_QUESTIONS) {
      expect(question.trim().length).toBeGreaterThan(5);
    }
  });

  it('puts the numeric context and guardrails in the system prompt', () => {
    const prompt = buildAssistantSystemPrompt(makeContext());
    expect(prompt).toContain('只能使用 <context> 裡出現的數字');
    expect(prompt).toContain('不要自行加總');
    expect(prompt).toContain('繁體中文');
    expect(prompt).toContain('不要出現 JSON 欄位名稱');
    expect(prompt).toContain('不要用 Markdown 粗體');
    expect(prompt).toContain('"income":60000');
    expect(prompt).toContain('"hasMarketQuotes":false');
    expect(prompt).not.toContain('不該出現在提示裡的備註');
    expect(prompt).toContain('<context>');
    expect(prompt).toContain('</context>');
  });

  it('builds system + history + current question in order', () => {
    const messages = buildAssistantMessages(
      makeContext(),
      '  我的儲蓄率如何？  ',
      [
        { role: 'user', content: '上一個問題' },
        { role: 'assistant', content: '上一個回答' },
      ],
    );

    expect(messages[0].role).toBe('system');
    expect(messages[1]).toEqual({ role: 'user', content: '上一個問題' });
    expect(messages[2]).toEqual({ role: 'assistant', content: '上一個回答' });
    expect(messages[messages.length - 1]).toEqual({
      role: 'user',
      content: '我的儲蓄率如何？',
    });
  });

  it('drops system messages and caps history to the newest messages', () => {
    const history: ChatMessage[] = Array.from({ length: 25 }, (_, index) => ({
      role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      content: `訊息 ${index}`,
    }));
    history.push({ role: 'system', content: '不該保留的系統訊息' });

    const messages = buildAssistantMessages(makeContext(), '現在的問題', history);
    const historyMessages = messages.slice(1, -1);

    expect(historyMessages).toHaveLength(ASSISTANT_MAX_HISTORY_MESSAGES);
    expect(historyMessages.some(message => message.role === 'system')).toBe(false);
    expect(historyMessages[historyMessages.length - 1].content).toBe('訊息 24');
  });

  it('keeps the history under the character budget', () => {
    const history = Array.from({ length: 10 }, (_, index) => ({
      role: 'user' as const,
      content: `${index}-${'x'.repeat(500)}`,
    }));

    const messages = buildAssistantMessages(makeContext(), '問題', history);
    const historyChars = messages
      .slice(1, -1)
      .reduce((sum, message) => sum + message.content.length, 0);

    expect(historyChars).toBeLessThanOrEqual(3000);
    expect(messages.length).toBeLessThan(history.length + 2);
  });

  it('calls the API with the built messages', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ choices: [{ message: { content: '這是回答' } }] }),
    }) as unknown as typeof fetch;

    const answer = await askAssistant({
      question: '這個月支出如何？',
      context: makeContext(),
      config,
      fetchImpl,
    });

    expect(answer).toBe('這是回答');
    const body = JSON.parse((fetchImpl as jest.Mock).mock.calls[0][1].body);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[body.messages.length - 1]).toEqual({
      role: 'user',
      content: '這個月支出如何？',
    });
  });

  it('uses the model-specific output budget for Qwen', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ choices: [{ message: { content: 'ok' } }] }),
    }) as unknown as typeof fetch;

    await askAssistant({
      question: '這個月支出如何？',
      context: makeContext(),
      config: { ...config, model: 'qwen/qwen3.8-27b' },
      fetchImpl,
    });

    const body = JSON.parse((fetchImpl as jest.Mock).mock.calls[0][1].body);
    expect(body.max_tokens).toBe(700);
  });

  it('retries once with minimal context when the request is too large', async () => {
    const tooLarge = {
      ok: false,
      status: 413,
      headers: {
        get: (name: string) => (name.toLowerCase() === 'retry-after' ? '4' : null),
      },
      json: async () => ({
        error: {
          message: 'Request too large for model `qwen/qwen3.8-27b` on input tokens per minute',
        },
      }),
    };
    const success = {
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ choices: [{ message: { content: '已降級成功' } }] }),
    };
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(tooLarge)
      .mockResolvedValueOnce(success) as unknown as typeof fetch;

    const answer = await askAssistant({
      question: '最近生活費如何？',
      context: makeContext(),
      config: { ...config, model: 'qwen/qwen3.8-27b' },
      history: [{ role: 'user', content: '舊問題' }],
      fetchImpl,
    });

    expect(answer).toBe('已降級成功');
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    const firstBody = JSON.parse((fetchImpl as jest.Mock).mock.calls[0][1].body);
    const secondBody = JSON.parse((fetchImpl as jest.Mock).mock.calls[1][1].body);
    expect(firstBody.max_tokens).toBe(700);
    expect(secondBody.max_tokens).toBe(600);
    expect(secondBody.messages).toHaveLength(2);
    expect(secondBody.messages.some((message: { content: string }) => message.content === '舊問題'))
      .toBe(false);
  });

  it('refuses to ask when there is no data', async () => {
    const emptyContext = buildAssistantContext({
      index: buildRecordIndex([]),
      today: new Date(2026, 1, 15),
    });
    const fetchImpl = jest.fn() as unknown as typeof fetch;

    await expect(askAssistant({
      question: '有任何建議嗎？',
      context: emptyContext,
      config,
      fetchImpl,
    })).rejects.toThrow('目前沒有可分析的交易資料');

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects an empty question before calling the API', async () => {
    const fetchImpl = jest.fn() as unknown as typeof fetch;
    await expect(askAssistant({
      question: '   ',
      context: makeContext(),
      config,
      fetchImpl,
    })).rejects.toThrow('請先輸入問題');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
