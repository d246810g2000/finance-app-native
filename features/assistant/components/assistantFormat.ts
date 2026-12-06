import { AI_MODEL_OPTIONS } from '../../../services/ai/aiConfig';
import type { AssistantContext } from '../../../services/ai/aiContext';
import { formatInteger } from '../../../utils/format';

/** 手機畫面用純文字：拿掉模型偶爾吐出的 Markdown 標記。 */
export function cleanAnswer(text: string): string {
    return text
        .replace(/```[a-zA-Z]*\n?/g, '')
        .replace(/```/g, '')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .trim();
}

export function modelLabel(modelId: string): string {
    return AI_MODEL_OPTIONS.find(option => option.id === modelId)?.label ?? modelId;
}

export function periodLabel(context: AssistantContext): string {
    if (!context.period.window) return '尚無資料';
    return `${context.period.window}・${formatInteger(context.period.recordCount)} 筆`;
}