export type ChatEntry = {
    id: string;
    role: 'user' | 'assistant';
    content: string;
};

export const MAX_INPUT_CHARS = 1000;

export function makeId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}