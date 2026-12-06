import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { readStoredJson, writeStoredJson } from '../persistence/jsonFileStore';

/** Groq 的 OpenAI 相容端點。金鑰為 gsk_ 開頭（不是 xAI Grok）。 */
export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
export const DEFAULT_AI_MODEL = 'openai/gpt-oss-120b';

/** 免費方案可用、支援中文與 reasoning 的模型；第一個是預設。 */
export const AI_MODEL_OPTIONS = [
    {
        id: 'openai/gpt-oss-120b',
        label: 'GPT-OSS 120B',
        hint: '最強、131K 上下文，預設',
        /** 免費方案 input tokens／分鐘；僅供選擇提示與除錯。 */
        inputTokenLimit: 8000,
        maxOutputTokens: 1200,
        contextProfile: 'full' as const,
    },
    {
        id: 'openai/gpt-oss-20b',
        label: 'GPT-OSS 20B',
        hint: '更快、更省，適合短問答',
        inputTokenLimit: 8000,
        maxOutputTokens: 1000,
        contextProfile: 'full' as const,
    },
    {
        id: 'qwen/qwen3.8-27b',
        label: 'Qwen3.8 27B',
        hint: '中文語感佳；免費額度較小（7000 ITPM）',
        inputTokenLimit: 7000,
        maxOutputTokens: 700,
        contextProfile: 'compact' as const,
    },
] as const;

export type AiModelOption = (typeof AI_MODEL_OPTIONS)[number];
export type AiModelId = AiModelOption['id'];

export function getAiModelOption(modelId: string): AiModelOption {
    return AI_MODEL_OPTIONS.find(option => option.id === modelId) ?? AI_MODEL_OPTIONS[0];
}

export interface AiSettings {
    apiKey: string;
    model: string;
}

export interface AiConfig extends AiSettings {
    baseUrl: string;
    source: 'saved' | 'env' | 'missing';
}

const AI_CONFIG_FILE = 'ai_config.json';
/** SecureStore 金鑰；勿把真正 secret 放進 EXPO_PUBLIC_*（會打進 bundle）。 */
const API_KEY_SECURE_ID = 'finance_groq_api_key';

type StoredAiFile = {
    apiKey?: string;
    model?: string;
};

/** EXPO_PUBLIC_* 會在打包時內嵌；僅供本機開發 fallback，發佈勿放真實金鑰。 */
// 必須用靜態成員存取，Expo／Metro 才能把值內嵌進 bundle。
const ENV_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY ?? '';
const ENV_MODEL = process.env.EXPO_PUBLIC_GROQ_MODEL ?? '';

export function readEnvApiKey(): string {
    return String(ENV_API_KEY).trim();
}

export function readEnvModel(): string {
    return String(ENV_MODEL).trim();
}

function canUseSecureStore(): boolean {
    return Platform.OS === 'ios' || Platform.OS === 'android';
}

async function readSecureApiKey(): Promise<string> {
    if (!canUseSecureStore()) return '';
    try {
        return (await SecureStore.getItemAsync(API_KEY_SECURE_ID))?.trim() ?? '';
    } catch {
        return '';
    }
}

async function writeSecureApiKey(apiKey: string): Promise<void> {
    if (!canUseSecureStore()) return;
    const trimmed = apiKey.trim();
    try {
        if (!trimmed) {
            await SecureStore.deleteItemAsync(API_KEY_SECURE_ID);
            return;
        }
        await SecureStore.setItemAsync(API_KEY_SECURE_ID, trimmed);
    } catch (error) {
        console.error('Failed to persist AI API key in SecureStore', error);
        throw error;
    }
}

/** 已存設定優先，其次環境變數；都沒有時 source=missing。 */
export function resolveAiConfig(saved?: Partial<AiSettings> | null): AiConfig {
    const savedKey = String(saved?.apiKey ?? '').trim();
    const envKey = readEnvApiKey();
    const apiKey = savedKey || envKey;
    const model = String(saved?.model ?? '').trim() || readEnvModel() || DEFAULT_AI_MODEL;

    return {
        apiKey,
        model,
        baseUrl: GROQ_BASE_URL,
        source: savedKey ? 'saved' : envKey ? 'env' : 'missing',
    };
}

/** 讀取本機設定；壞檔不應讓助手整個打不開。原生平台金鑰走 SecureStore。 */
export async function loadAiConfig(): Promise<AiConfig> {
    let savedFile: StoredAiFile | undefined;
    try {
        savedFile = await readStoredJson<StoredAiFile>(AI_CONFIG_FILE);
    } catch {
        savedFile = undefined;
    }

    let secureKey = await readSecureApiKey();
    const legacyKey = String(savedFile?.apiKey ?? '').trim();

    // 舊版把金鑰寫在 json：遷移到 SecureStore 後清掉檔內金鑰
    if (!secureKey && legacyKey && canUseSecureStore()) {
        try {
            await writeSecureApiKey(legacyKey);
            secureKey = legacyKey;
            await writeStoredJson(AI_CONFIG_FILE, {
                model: String(savedFile?.model ?? '').trim() || DEFAULT_AI_MODEL,
            });
        } catch {
            // 遷移失敗仍可用 legacyKey 當次 session
            secureKey = legacyKey;
        }
    }

    const apiKeyForResolve = secureKey || legacyKey;
    return resolveAiConfig({
        apiKey: apiKeyForResolve,
        model: savedFile?.model,
    });
}

/** 模型寫入 json；金鑰寫入 SecureStore（Web 仍寫入 json，僅本機開發）。 */
export async function saveAiSettings(settings: AiSettings): Promise<void> {
    const model = settings.model.trim() || DEFAULT_AI_MODEL;
    const apiKey = settings.apiKey.trim();

    if (canUseSecureStore()) {
        await writeSecureApiKey(apiKey);
        await writeStoredJson(AI_CONFIG_FILE, { model });
        return;
    }

    await writeStoredJson(AI_CONFIG_FILE, {
        apiKey,
        model,
    });
}

/** 顯示用：gsk_abcd…wxyz，避免設定頁把完整金鑰露在畫面上。 */
export function maskApiKey(key: string): string {
    const trimmed = key.trim();
    if (!trimmed) return '未設定';
    if (trimmed.length <= 10) return `${trimmed.slice(0, 3)}…`;
    return `${trimmed.slice(0, 7)}…${trimmed.slice(-4)}`;
}
