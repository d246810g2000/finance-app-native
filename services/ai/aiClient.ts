import { GROQ_BASE_URL } from './aiConfig';

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
    role: ChatRole;
    content: string;
}

export type AiErrorCode =
    | 'missing-key'
    | 'unauthorized'
    | 'rate-limit'
    | 'not-found'
    | 'bad-request'
    | 'too-large'
    | 'timeout'
    | 'network'
    | 'server'
    | 'bad-response';

const ERROR_LABELS: Record<AiErrorCode, string> = {
    'missing-key': '尚未設定 Groq API 金鑰',
    unauthorized: 'API 金鑰無效或已失效',
    'rate-limit': '請求太頻繁，請稍候再試',
    'not-found': '找不到指定的模型',
    'bad-request': '請求格式被 API 拒絕',
    'too-large': '這次請求超過模型的免費 token 額度',
    timeout: '連線逾時，請檢查網路後重試',
    network: '無法連上 Groq，請檢查網路',
    server: 'Groq 服務暫時異常，請稍後重試',
    'bad-response': 'API 回傳格式不完整',
};

export class AiRequestError extends Error {
    readonly code: AiErrorCode;
    readonly status?: number;
    readonly retryAfterSeconds?: number;

    constructor(code: AiErrorCode, options: {
        status?: number;
        retryAfterSeconds?: number;
        detail?: string;
    } = {}) {
        super(options.detail || ERROR_LABELS[code]);
        this.name = 'AiRequestError';
        this.code = code;
        this.status = options.status;
        this.retryAfterSeconds = options.retryAfterSeconds;
    }
}

export function describeAiError(error: unknown): string {
    if (error instanceof AiRequestError) {
        if (error.code === 'too-large') {
            const wait = error.retryAfterSeconds ? `（約 ${error.retryAfterSeconds} 秒後可再試）` : '';
            return `免費額度不足${wait}。請切換 GPT-OSS 120B、清除對話，或稍後再試。`;
        }
        if (error.code === 'rate-limit' && error.retryAfterSeconds) {
            return `${ERROR_LABELS[error.code]}（約 ${error.retryAfterSeconds} 秒後）`;
        }
        return error.message && error.message !== ERROR_LABELS[error.code]
            ? `${ERROR_LABELS[error.code]}：${error.message}`
            : ERROR_LABELS[error.code];
    }
    if (error instanceof Error && error.message) return error.message;
    return '發生未知錯誤，請重試';
}

export interface GroqChatRequest {
    apiKey: string;
    messages: ChatMessage[];
    model: string;
    baseUrl?: string;
    temperature?: number;
    maxTokens?: number;
    /** 預設 30 秒；呼叫端可縮短或延長。 */
    timeoutMs?: number;
    /** 讓畫面可以中止請求。 */
    signal?: AbortSignal;
    /** 測試注入用。 */
    fetchImpl?: typeof fetch;
}

interface GroqChoiceMessage {
    role?: string;
    content?: string | null;
    reasoning?: string | null;
}

interface GroqResponseBody {
    choices?: Array<{ message?: GroqChoiceMessage }>;
    error?: { message?: string; type?: string };
}

function readRetryAfter(response: Response): number | undefined {
    const raw = response.headers?.get?.('retry-after');
    if (!raw) return undefined;
    const seconds = Number.parseInt(raw, 10);
    return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined;
}

async function readErrorDetail(response: Response): Promise<string | undefined> {
    try {
        const body = await response.json() as GroqResponseBody;
        const message = body?.error?.message;
        return typeof message === 'string' && message.trim() ? message.trim().slice(0, 200) : undefined;
    } catch {
        return undefined;
    }
}

function mapHttpError(status: number): AiErrorCode {
    if (status === 401 || status === 403) return 'unauthorized';
    if (status === 404) return 'not-found';
    if (status === 413) return 'too-large';
    if (status === 429) return 'rate-limit';
    if (status >= 400 && status < 500) return 'bad-request';
    return 'server';
}

/**
 * 呼叫 Groq 的 OpenAI 相容 chat completions。
 * 只回傳正式回答（content）；reasoning 不會顯示給使用者。
 */
export async function callGroqChat(request: GroqChatRequest): Promise<string> {
    const apiKey = request.apiKey.trim();
    if (!apiKey) throw new AiRequestError('missing-key');

    const {
        messages,
        model,
        baseUrl = GROQ_BASE_URL,
        temperature = 0.3,
        maxTokens = 1400,
        timeoutMs = 30_000,
        signal,
        fetchImpl = fetch,
    } = request;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const abortListener = () => controller.abort();
    if (signal) {
        if (signal.aborted) controller.abort();
        else signal.addEventListener('abort', abortListener);
    }

    let response: Response;
    try {
        response = await fetchImpl(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model,
                messages,
                temperature,
                max_tokens: maxTokens,
                stream: false,
            }),
            signal: controller.signal,
        });
    } catch (error) {
        if (controller.signal.aborted) {
            throw new AiRequestError('timeout', {
                detail: signal?.aborted ? '已取消請求' : undefined,
            });
        }
        throw new AiRequestError('network', {
            detail: error instanceof Error ? error.message : undefined,
        });
    } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', abortListener);
    }

    if (!response.ok) {
        let code = mapHttpError(response.status);
        const detail = await readErrorDetail(response);
        // Groq 對 ITPM 超額可能回 400/413，字串辨識比 status 可靠。
        if (detail && /request too large|reduce your message size|tokens per minute/i.test(detail)) {
            code = 'too-large';
        }
        throw new AiRequestError(code, {
            status: response.status,
            retryAfterSeconds: readRetryAfter(response),
            detail,
        });
    }

    let body: GroqResponseBody;
    try {
        body = await response.json() as GroqResponseBody;
    } catch {
        throw new AiRequestError('bad-response', { status: response.status });
    }

    const content = body?.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim() === '') {
        throw new AiRequestError('bad-response', {
            status: response.status,
            detail: body?.choices?.[0]?.message?.reasoning ? '模型只回傳推理內容' : undefined,
        });
    }

    return content.trim();
}
