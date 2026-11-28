export type MessageRole = 'user' | 'assistant' | 'system';
export interface Message {
    id: string;
    sessionId: string;
    chatbotId: string;
    role: MessageRole;
    content: string;
    createdAt: Date;
}
export interface ChatSession {
    id: string;
    chatbotId: string;
    visitorId: string;
    metadata: Record<string, unknown>;
    createdAt: Date;
    updatedAt: Date;
}
