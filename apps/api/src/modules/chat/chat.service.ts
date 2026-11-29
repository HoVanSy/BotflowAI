import { and, desc, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  chatbotDomains,
  chatbots,
  conversations,
  messages,
  usageLogs,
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
  role: 'user' | 'assistant' | 'system';
  content: string;
  tokensUsed?: number;
}) {
  const [saved] = await db
    .insert(messages)
    .values({
      conversationId: input.conversationId,
      role: input.role,
      content: input.content,
      tokensUsed: input.tokensUsed ?? 0,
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
  await assertWorkspaceTokenQuota(bot.workspaceId);

  const conversation = await getOrCreateConversation({
    chatbotId: bot.id,
    visitorId: input.sessionId,
  });

  const userTokens = estimateTokens(input.message);
  await saveMessage({
    conversationId: conversation.id,
    role: 'user',
    content: input.message,
    tokensUsed: userTokens,
  });

  const history = await getRecentHistory(conversation.id, 8);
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

  const contents = history.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const apiKey = getGeminiApiKey();
  const modelName = normalizeModelId(bot.modelName);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const requestBody = JSON.stringify({
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents,
    generationConfig: {
      temperature: bot.temperature ?? 0.3,
      maxOutputTokens: bot.maxTokens ?? 4096,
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
  const totalTokens = userTokens + outputTokens;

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
