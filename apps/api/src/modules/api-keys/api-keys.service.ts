import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { chatbotApiKeys, workspaces } from '../../db/schema.js';
import { getChatbotInWorkspace } from '../chatbots/chatbots.service.js';
import { getPlanConfig } from '../billing/plans.config.js';
import {
  createApiKeySecret,
  hashApiKeySecret,
  isApiKeySecretFormat,
} from './api-keys.security.js';

function createStatusError(message: string, statusCode: number) {
  return Object.assign(new Error(message), { statusCode });
}

export async function listChatbotApiKeys(chatbotId: string, workspaceId: string) {
  await getChatbotInWorkspace(chatbotId, workspaceId);

  return db
    .select({
      id: chatbotApiKeys.id,
      name: chatbotApiKeys.name,
      keyPrefix: chatbotApiKeys.keyPrefix,
      createdAt: chatbotApiKeys.createdAt,
      lastUsedAt: chatbotApiKeys.lastUsedAt,
      revokedAt: chatbotApiKeys.revokedAt,
    })
    .from(chatbotApiKeys)
    .where(
      and(
        eq(chatbotApiKeys.chatbotId, chatbotId),
        eq(chatbotApiKeys.workspaceId, workspaceId)
      )
    )
    .orderBy(desc(chatbotApiKeys.createdAt));
}

export async function createChatbotApiKey(input: {
  chatbotId: string;
  workspaceId: string;
  userId: string;
  name: string;
}) {
  await getChatbotInWorkspace(input.chatbotId, input.workspaceId);
  const [workspace] = await db
    .select({ plan: workspaces.plan })
    .from(workspaces)
    .where(eq(workspaces.id, input.workspaceId))
    .limit(1);

  if (!workspace) {
    throw createStatusError('Workspace không tồn tại', 404);
  }
  if (!getPlanConfig(workspace.plan).apiAccess) {
    throw createStatusError('API key chỉ khả dụng từ gói Edition trở lên', 403);
  }

  const secret = createApiKeySecret();
  const [created] = await db
    .insert(chatbotApiKeys)
    .values({
      workspaceId: input.workspaceId,
      chatbotId: input.chatbotId,
      createdBy: input.userId,
      name: input.name.trim(),
      keyPrefix: secret.slice(0, 16),
      keyHash: hashApiKeySecret(secret),
    })
    .returning({
      id: chatbotApiKeys.id,
      name: chatbotApiKeys.name,
      keyPrefix: chatbotApiKeys.keyPrefix,
      createdAt: chatbotApiKeys.createdAt,
    });

  return { ...created, secret };
}

export async function revokeChatbotApiKey(
  chatbotId: string,
  workspaceId: string,
  apiKeyId: string
) {
  await getChatbotInWorkspace(chatbotId, workspaceId);
  const [revoked] = await db
    .update(chatbotApiKeys)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(chatbotApiKeys.id, apiKeyId),
        eq(chatbotApiKeys.chatbotId, chatbotId),
        eq(chatbotApiKeys.workspaceId, workspaceId)
      )
    )
    .returning({ id: chatbotApiKeys.id, revokedAt: chatbotApiKeys.revokedAt });

  if (!revoked) {
    throw createStatusError('API key không tồn tại trong chatbot này', 404);
  }
  return revoked;
}

export async function authenticateChatbotApiKey(secret: string) {
  if (!isApiKeySecretFormat(secret)) return null;

  const [key] = await db
    .select({
      id: chatbotApiKeys.id,
      chatbotId: chatbotApiKeys.chatbotId,
      plan: workspaces.plan,
    })
    .from(chatbotApiKeys)
    .innerJoin(workspaces, eq(chatbotApiKeys.workspaceId, workspaces.id))
    .where(
      and(
        eq(chatbotApiKeys.keyHash, hashApiKeySecret(secret)),
        isNull(chatbotApiKeys.revokedAt)
      )
    )
    .limit(1);

  if (!key || !getPlanConfig(key.plan).apiAccess) return null;

  await db
    .update(chatbotApiKeys)
    .set({ lastUsedAt: new Date() })
    .where(eq(chatbotApiKeys.id, key.id));

  return { chatbotId: key.chatbotId };
}
