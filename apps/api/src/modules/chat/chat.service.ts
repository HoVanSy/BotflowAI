import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  chatbotDomains,
  chatbots,
  conversations,
  messages,
  usageLogs,
  users,
} from '../../db/schema.js';
import { estimateTokens } from '../knowledge/chunker.js';
import { searchSimilarChunks } from '../knowledge/rag.service.js';
import { normalizeModelId } from '../models/models.service.js';
import { assertWorkspaceTokenQuota } from '../analytics/analytics.service.js';

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) {
    throw new Error('Missing GEMINI_API_KEY in environment variables');
  }
  return key;
}

function extractHostname(originOrReferer?: string): string | null {
  if (!originOrReferer) return null;
  try {
    return new URL(originOrReferer).hostname.toLowerCase();
  } catch {
    return null;
  }
}

async function verifyDomainAllowlist(chatbotId: string, originOrReferer?: string) {
  const allowedRows = await db
    .select({ domain: chatbotDomains.domain })
    .from(chatbotDomains)
    .where(eq(chatbotDomains.chatbotId, chatbotId));

  if (allowedRows.length === 0) return;

  const requestHost = extractHostname(originOrReferer);
  if (!requestHost) {
    const err = new Error('Missing Origin/Referer header for domain-restricted chatbot') as Error & {
      statusCode?: number;
    };
    err.statusCode = 403;
    throw err;
  }

  if (
    process.env.NODE_ENV !== 'production' &&
    (requestHost === 'localhost' || requestHost === '127.0.0.1')
  ) {
    return;
  }

  const isAllowed = allowedRows.some((row) => {
    const allowed = row.domain.toLowerCase();
    return requestHost === allowed || requestHost.endsWith(`.${allowed}`);
  });

  if (!isAllowed) {
    const err = new Error(`Domain "${requestHost}" is not allowed for this chatbot`) as Error & {
      statusCode?: number;
    };
    err.statusCode = 403;
    throw err;
  }
}

export async function getOrCreateConversation(input: {
  chatbotId: string;
  visitorId: string;
}) {
  const [existing] = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.chatbotId, input.chatbotId),
        eq(conversations.visitorId, input.visitorId)
      )
    )
    .orderBy(desc(conversations.startedAt))
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(conversations)
    .values({
      chatbotId: input.chatbotId,
      visitorId: input.visitorId,
    })
    .returning();

  return created;
}

export async function saveMessage(input: {
  conversationId: string;
  role: 'user' | 'assistant' | 'human' | 'system';
  content: string;
  tokensUsed?: number;
  senderId?: string;
}) {
  const [saved] = await db
    .insert(messages)
    .values({
      conversationId: input.conversationId,
      role: input.role,
      content: input.content,
      tokensUsed: input.tokensUsed ?? 0,
      senderId: input.senderId,
    })
    .returning();

  return saved;
}

export async function getRecentHistory(conversationId: string, limit = 8) {
  const rows = await db
    .select({
      role: messages.role,
      content: messages.content,
    })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(limit);

  return rows.reverse().filter((m) => m.role === 'user' || m.role === 'assistant');
}

export async function streamRagReply(input: {
  chatbotId: string;
  sessionId: string;
  message: string;
  originHeader?: string;
  onToken: (token: string) => void;
}) {
  const startedAt = Date.now();

  const [bot] = await db
    .select()
    .from(chatbots)
    .where(eq(chatbots.id, input.chatbotId))
    .limit(1);

  if (!bot) {
    const err = new Error('Chatbot not found') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  if (bot.status !== 'active') {
    const err = new Error('Chatbot is not active') as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }

  await verifyDomainAllowlist(bot.id, input.originHeader);

  const conversation = await getOrCreateConversation({
    chatbotId: bot.id,
    visitorId: input.sessionId,
  });

  const userTokens = estimateTokens(input.message);
  if (conversation.status === 'waiting_human' || conversation.status === 'human') {
    await saveMessage({
      conversationId: conversation.id,
      role: 'user',
      content: input.message,
      tokensUsed: userTokens,
    });
    return {
      conversationId: conversation.id,
      messageId: null,
      responseTimeMs: Date.now() - startedAt,
      tokensUsed: userTokens,
      handoff: true,
      handoffStatus: conversation.status,
      citations: [],
    };
  }

  const history = await getRecentHistory(conversation.id, 7);
  const retrieved = await searchSimilarChunks({
    workspaceId: bot.workspaceId,
    chatbotId: bot.id,
    query: input.message,
    limit: 5,
  });

  const contextBlock =
    retrieved.length > 0
      ? retrieved
          .map(
            (chunk, i) =>
              `[Nguồn ${i + 1} - ${chunk.filename} (độ tương đồng=${chunk.similarity})]\n${chunk.content}`
          )
          .join('\n\n---\n\n')
      : 'Không tìm thấy tài liệu tham chiếu phù hợp.';

  const systemInstruction = `${bot.systemPrompt}

Quy tắc trả lời:
- Ưu tiên bám sát thông tin trong phần TÀI LIỆU THAM KHẢO bên dưới nếu câu hỏi liên quan đến tài liệu.
- Nếu thông tin không có trong tài liệu, hãy nói rõ tài liệu hiện tại chưa đề cập trước khi trả lời theo kiến thức chung.

TÀI LIỆU THAM KHẢO:
${contextBlock}`;

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: input.message }] },
  ];

  const inputTokens =
    estimateTokens(systemInstruction) +
    contents.reduce((total, message) => total + estimateTokens(message.parts[0].text), 0);
  const tokenQuota = await assertWorkspaceTokenQuota(bot.workspaceId, inputTokens + 1);
  const maxOutputTokens = Math.min(
    bot.maxTokens ?? 4096,
    tokenQuota.remainingTokens - inputTokens
  );

  await saveMessage({
    conversationId: conversation.id,
    role: 'user',
    content: input.message,
    tokensUsed: userTokens,
  });

  const apiKey = getGeminiApiKey();
  const modelName = normalizeModelId(bot.modelName);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      temperature: bot.temperature ?? 0.3,
      maxOutputTokens,
      thinkingConfig: {
        thinkingLevel: 'LOW',
      },
    },
  });

  let res: Response | null = null;
  let lastErrText = '';
  const maxRetries = 3;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: requestBody,
    });

    if (res.ok && res.body) break;

    lastErrText = await res.text().catch(() => '');
    const isTransient = res.status === 503 || res.status === 429;
    if (!isTransient || attempt === maxRetries) {
      throw new Error(
        res.status === 503
          ? `Hệ thống AI (${modelName}) đang quá tải tạm thời. Vui lòng thử lại sau vài giây.`
          : `Gemini (${modelName}) error (${res.status}): ${lastErrText}`
      );
    }

    await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
  }

  if (!res || !res.ok || !res.body) {
    throw new Error(`Gemini (${modelName}) error: ${lastErrText}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullReply = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;

      try {
        const parsed = JSON.parse(jsonStr) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string; thought?: boolean }> };
          }>;
        };
        const delta =
          parsed.candidates?.[0]?.content?.parts
            ?.filter((p) => !p.thought)
            .map((p) => p.text ?? '')
            .join('') ?? '';

        if (delta) {
          fullReply += delta;
          input.onToken(delta);
        }
      } catch {
        // Bỏ qua mảnh chunk JSON chưa hoàn chỉnh
      }
    }
  }

  const elapsedMs = Date.now() - startedAt;
  const outputTokens = estimateTokens(fullReply);
  const totalTokens = inputTokens + outputTokens;

  const assistantMsg = await saveMessage({
    conversationId: conversation.id,
    role: 'assistant',
    content: fullReply,
    tokensUsed: outputTokens,
  });

  await db.insert(usageLogs).values({
    workspaceId: bot.workspaceId,
    chatbotId: bot.id,
    conversationId: conversation.id,
    model: modelName,
    tokensUsed: totalTokens,
  });

  return {
    conversationId: conversation.id,
    messageId: assistantMsg.id,
    responseTimeMs: elapsedMs,
    tokensUsed: totalTokens,
    citations: retrieved.map((r) => ({
      documentId: r.documentId,
      filename: r.filename,
      similarity: r.similarity,
    })),
  };
}

export async function getPublicWidgetConfig(chatbotId: string, originHeader?: string) {
  const [bot] = await db
    .select({
      id: chatbots.id,
      name: chatbots.name,
      widgetConfig: chatbots.widgetConfig,
    })
    .from(chatbots)
    .where(eq(chatbots.id, chatbotId))
    .limit(1);

  if (!bot) {
    const err = new Error('Chatbot not found') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  await verifyDomainAllowlist(bot.id, originHeader);

  const rawConfig =
    bot.widgetConfig && typeof bot.widgetConfig === 'object'
      ? (bot.widgetConfig as Record<string, unknown>)
      : {};
  const launcherIcon =
    (['chat', 'bot', 'headphones', 'sparkles'] as const).find(
      (icon) => icon === rawConfig.launcherIcon
    ) ?? 'chat';

  return {
    chatbotId: bot.id,
    name: bot.name,
    widgetConfig: {
      themeColor: typeof rawConfig.themeColor === 'string' ? rawConfig.themeColor : '#2563eb',
      position: rawConfig.position === 'bottom-left' ? 'bottom-left' : 'bottom-right',
      launcherIcon,
      welcomeMessage:
        typeof rawConfig.welcomeMessage === 'string'
          ? rawConfig.welcomeMessage
          : `Xin chào! Tôi là ${bot.name}. Tôi có thể giúp gì cho bạn?`,
      placeholder:
        typeof rawConfig.placeholder === 'string'
          ? rawConfig.placeholder
          : 'Nhập câu hỏi của bạn...',
      botTitle: typeof rawConfig.botTitle === 'string' ? rawConfig.botTitle : bot.name,
      showBranding: rawConfig.showBranding !== false,
    },
  };
}

export async function requestHumanHandoff(chatbotId: string, sessionId: string) {
  const conversation = await getOrCreateConversation({
    chatbotId,
    visitorId: sessionId,
  });

  await db
    .update(conversations)
    .set({
      status: 'waiting_human',
      handoffRequestedAt: new Date(),
    })
    .where(eq(conversations.id, conversation.id));

  await saveMessage({
    conversationId: conversation.id,
    role: 'assistant',
    content:
      'Đã ghi nhận yêu cầu trò chuyện trực tiếp. Nhân viên hỗ trợ sẽ tham gia hội thoại sớm.',
  });

  return { conversationId: conversation.id, status: 'waiting_human' };
}

export async function listWorkspaceConversations(
  workspaceId: string,
  status?: 'bot' | 'waiting_human' | 'human' | 'closed'
) {
  const query = db
    .select({
      id: conversations.id,
      chatbotId: conversations.chatbotId,
      chatbotName: chatbots.name,
      visitorId: conversations.visitorId,
      status: conversations.status,
      assignedTo: conversations.assignedTo,
      assignedName: users.fullName,
      handoffRequestedAt: conversations.handoffRequestedAt,
      startedAt: conversations.startedAt,
      endedAt: conversations.endedAt,
    })
    .from(conversations)
    .innerJoin(chatbots, eq(conversations.chatbotId, chatbots.id))
    .leftJoin(users, eq(conversations.assignedTo, users.id))
    .where(
      status
        ? and(eq(chatbots.workspaceId, workspaceId), eq(conversations.status, status))
        : eq(chatbots.workspaceId, workspaceId)
    )
    .orderBy(desc(conversations.handoffRequestedAt), desc(conversations.startedAt));

  const rows = await query;
  return Promise.all(
    rows.map(async (row) => {
      const [unread] = await db
        .select({
          unreadCount: sql<number>`count(*)::int`,
        })
        .from(messages)
        .where(
          and(
            eq(messages.conversationId, row.id),
            eq(messages.role, 'user'),
            eq(messages.readByStaff, false)
          )
        );
      return {
        ...row,
        unreadCount: Number(unread?.unreadCount ?? 0),
      };
    })
  );
}

async function assertConversationInWorkspace(conversationId: string, workspaceId: string) {
  const [row] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .innerJoin(chatbots, eq(conversations.chatbotId, chatbots.id))
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(chatbots.workspaceId, workspaceId)
      )
    )
    .limit(1);

  if (!row) {
    const err = new Error('Không tìm thấy hội thoại trong Workspace') as Error & {
      statusCode?: number;
    };
    err.statusCode = 404;
    throw err;
  }
}

export async function getConversationMessages(
  conversationId: string,
  workspaceId: string
) {
  await assertConversationInWorkspace(conversationId, workspaceId);

  await db
    .update(messages)
    .set({ readByStaff: true })
    .where(
      and(
        eq(messages.conversationId, conversationId),
        eq(messages.role, 'user')
      )
    );

  return db
    .select({
      id: messages.id,
      role: messages.role,
      senderId: messages.senderId,
      senderName: users.fullName,
      content: messages.content,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .leftJoin(users, eq(messages.senderId, users.id))
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));
}

export async function claimConversation(
  conversationId: string,
  workspaceId: string,
  agentUserId: string
) {
  await assertConversationInWorkspace(conversationId, workspaceId);

  const [updated] = await db
    .update(conversations)
    .set({
      status: 'human',
      assignedTo: agentUserId,
    })
    .where(eq(conversations.id, conversationId))
    .returning();

  return updated;
}

export async function replyAsHuman(
  conversationId: string,
  workspaceId: string,
  agentUserId: string,
  content: string
) {
  await assertConversationInWorkspace(conversationId, workspaceId);

  await db
    .update(conversations)
    .set({ status: 'human', assignedTo: agentUserId })
    .where(eq(conversations.id, conversationId));

  return saveMessage({
    conversationId,
    role: 'human',
    senderId: agentUserId,
    content: content.trim(),
  });
}

export async function getPublicConversationMessages(
  chatbotId: string,
  sessionId: string
) {
  const conversation = await getOrCreateConversation({
    chatbotId,
    visitorId: sessionId,
  });

  await db
    .update(messages)
    .set({ readByVisitor: true })
    .where(
      and(
        eq(messages.conversationId, conversation.id),
        eq(messages.role, 'human')
      )
    );

  return db
    .select({
      id: messages.id,
      role: messages.role,
      content: messages.content,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(eq(messages.conversationId, conversation.id))
    .orderBy(asc(messages.createdAt));
}

export async function saveVisitorMessage(
  chatbotId: string,
  sessionId: string,
  content: string
) {
  const conversation = await getOrCreateConversation({
    chatbotId,
    visitorId: sessionId,
  });

  return saveMessage({
    conversationId: conversation.id,
    role: 'user',
    content: content.trim(),
  });
}

export async function returnConversationToAi(
  chatbotId: string,
  sessionId: string
) {
  const conversation = await getOrCreateConversation({
    chatbotId,
    visitorId: sessionId,
  });

  const [updated] = await db
    .update(conversations)
    .set({
      status: 'bot',
      assignedTo: null,
    })
    .where(eq(conversations.id, conversation.id))
    .returning();

  return updated;
}
