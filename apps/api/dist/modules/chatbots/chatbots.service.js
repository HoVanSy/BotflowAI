import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { chatbotDomains, chatbots } from '../../db/schema.js';
import { DEFAULT_MODEL_ID } from '../models/models.service.js';
export function normalizeDomain(raw) {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed)
        return '';
    try {
        const withProtocol = trimmed.includes('://') ? trimmed : `https://${trimmed}`;
        const url = new URL(withProtocol);
        return url.hostname.replace(/^\.+|\.+$/g, '');
    }
    catch {
        return trimmed
            .replace(/^https?:\/\//, '')
            .split('/')[0]
            .split(':')[0]
            .trim();
    }
}
export async function createChatbot(input) {
    const [created] = await db
        .insert(chatbots)
        .values({
        workspaceId: input.workspaceId,
        name: input.name.trim(),
        description: input.description ?? null,
        systemPrompt: input.systemPrompt ??
            'Bạn là trợ lý AI hữu ích, trả lời chính xác dựa trên tài liệu được cung cấp.',
        modelName: input.modelName ?? DEFAULT_MODEL_ID,
        temperature: input.temperature ?? 0.3,
        maxTokens: input.maxTokens ?? 1024,
        widgetConfig: (input.widgetConfig ?? {}),
    })
        .returning();
    return created;
}
export async function listChatbotsByWorkspace(workspaceId) {
    return await db
        .select()
        .from(chatbots)
        .where(eq(chatbots.workspaceId, workspaceId))
        .orderBy(desc(chatbots.createdAt));
}
export async function getChatbotInWorkspace(chatbotId, workspaceId) {
    const [bot] = await db
        .select()
        .from(chatbots)
        .where(and(eq(chatbots.id, chatbotId), eq(chatbots.workspaceId, workspaceId)))
        .limit(1);
    if (!bot) {
        const err = new Error('Chatbot not found in this workspace');
        err.statusCode = 404;
        throw err;
    }
    return bot;
}
export async function updateChatbotInWorkspace(chatbotId, workspaceId, input) {
    const existing = await getChatbotInWorkspace(chatbotId, workspaceId);
    const currentConfig = existing.widgetConfig && typeof existing.widgetConfig === 'object'
        ? existing.widgetConfig
        : {};
    const nextWidgetConfig = input.widgetConfig
        ? { ...currentConfig, ...input.widgetConfig }
        : currentConfig;
    const [updated] = await db
        .update(chatbots)
        .set({
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.systemPrompt !== undefined ? { systemPrompt: input.systemPrompt } : {}),
        ...(input.modelName !== undefined ? { modelName: input.modelName } : {}),
        ...(input.temperature !== undefined ? { temperature: input.temperature } : {}),
        ...(input.maxTokens !== undefined ? { maxTokens: input.maxTokens } : {}),
        widgetConfig: nextWidgetConfig,
        updatedAt: new Date(),
    })
        .where(and(eq(chatbots.id, chatbotId), eq(chatbots.workspaceId, workspaceId)))
        .returning();
    return updated;
}
export async function deleteChatbotInWorkspace(chatbotId, workspaceId) {
    const [deleted] = await db
        .delete(chatbots)
        .where(and(eq(chatbots.id, chatbotId), eq(chatbots.workspaceId, workspaceId)))
        .returning({ id: chatbots.id });
    if (!deleted) {
        const err = new Error('Chatbot not found in this workspace');
        err.statusCode = 404;
        throw err;
    }
    return deleted;
}
export async function listChatbotDomains(chatbotId, workspaceId) {
    await getChatbotInWorkspace(chatbotId, workspaceId);
    return await db
        .select()
        .from(chatbotDomains)
        .where(eq(chatbotDomains.chatbotId, chatbotId))
        .orderBy(desc(chatbotDomains.createdAt));
}
export async function addChatbotDomain(chatbotId, workspaceId, rawDomain) {
    await getChatbotInWorkspace(chatbotId, workspaceId);
    const domain = normalizeDomain(rawDomain);
    if (!domain || !domain.includes('.')) {
        const err = new Error('Invalid domain format');
        err.statusCode = 400;
        throw err;
    }
    const [existing] = await db
        .select()
        .from(chatbotDomains)
        .where(and(eq(chatbotDomains.chatbotId, chatbotId), eq(chatbotDomains.domain, domain)))
        .limit(1);
    if (existing) {
        return existing;
    }
    const [created] = await db
        .insert(chatbotDomains)
        .values({
        chatbotId,
        domain,
    })
        .returning();
    return created;
}
export async function removeChatbotDomain(chatbotId, workspaceId, domainId) {
    await getChatbotInWorkspace(chatbotId, workspaceId);
    const [deleted] = await db
        .delete(chatbotDomains)
        .where(and(eq(chatbotDomains.id, domainId), eq(chatbotDomains.chatbotId, chatbotId)))
        .returning({ id: chatbotDomains.id });
    if (!deleted) {
        const err = new Error('Domain not found for this chatbot');
        err.statusCode = 404;
        throw err;
    }
    return deleted;
}
