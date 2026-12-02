import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  chatbots,
  conversations,
  messages,
  usageLogs,
  users,
  workspaces,
} from '../../db/schema.js';

function getStartOfCurrentMonth(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export function exceedsWorkspaceTokenQuota(
  usedTokens: number,
  monthlyTokenLimit: number,
  requestedTokens: number
): boolean {
  return usedTokens >= monthlyTokenLimit || requestedTokens > monthlyTokenLimit - usedTokens;
}

/**
 * Kiểm tra hạn mức token tháng của Workspace trước khi gọi AI.
 * Ném lỗi 429 nếu đã hết hạn mức.
 */
export async function assertWorkspaceTokenQuota(
  workspaceId: string,
  requestedTokens = 0
) {
  const [ws] = await db
    .select({
      id: workspaces.id,
      plan: workspaces.plan,
      monthlyTokenLimit: workspaces.monthlyTokenLimit,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!ws) {
    const err = new Error('Workspace không tồn tại') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  const startOfMonth = getStartOfCurrentMonth();
  const [usage] = await db
    .select({
      totalTokens: sql<number>`coalesce(sum(${usageLogs.tokensUsed}), 0)::int`,
    })
    .from(usageLogs)
    .where(
      and(
        eq(usageLogs.workspaceId, workspaceId),
        gte(usageLogs.createdAt, startOfMonth)
      )
    );

  const usedTokens = Number(usage?.totalTokens ?? 0);

  if (exceedsWorkspaceTokenQuota(usedTokens, ws.monthlyTokenLimit, requestedTokens)) {
    const err = new Error(
      `Workspace đã hết hoặc không đủ hạn mức ${ws.monthlyTokenLimit.toLocaleString('vi-VN')} token trong tháng này.`
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 429;
    err.code = 'TOKEN_QUOTA_EXCEEDED';
    throw err;
  }

  return {
    usedTokens,
    monthlyTokenLimit: ws.monthlyTokenLimit,
    remainingTokens: Math.max(0, ws.monthlyTokenLimit - usedTokens),
  };
}

/**
 * Lấy dữ liệu tổng quan Analytics cho Workspace
 */
export async function getWorkspaceAnalytics(workspaceId: string, days = 14) {
  const [ws] = await db
    .select({
      id: workspaces.id,
      name: workspaces.name,
      plan: workspaces.plan,
      monthlyTokenLimit: workspaces.monthlyTokenLimit,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!ws) {
    const err = new Error('Workspace không tồn tại') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  const startOfMonth = getStartOfCurrentMonth();
  const rangeStart = new Date();
  rangeStart.setUTCDate(rangeStart.getUTCDate() - (days - 1));
  rangeStart.setUTCHours(0, 0, 0, 0);

  // 1. Token đã dùng trong tháng hiện tại
  const [monthUsage] = await db
    .select({
      totalTokens: sql<number>`coalesce(sum(${usageLogs.tokensUsed}), 0)::int`,
      requestCount: sql<number>`count(*)::int`,
    })
    .from(usageLogs)
    .where(
      and(
        eq(usageLogs.workspaceId, workspaceId),
        gte(usageLogs.createdAt, startOfMonth)
      )
    );

  // 2. Tổng số hội thoại & tin nhắn trong khoảng `days` ngày gần nhất
  const [convStats] = await db
    .select({
      totalConversations: sql<number>`count(distinct ${conversations.id})::int`,
    })
    .from(conversations)
    .innerJoin(chatbots, eq(conversations.chatbotId, chatbots.id))
    .where(
      and(
        eq(chatbots.workspaceId, workspaceId),
        gte(conversations.startedAt, rangeStart)
      )
    );

  const [msgStats] = await db
    .select({
      totalMessages: sql<number>`count(${messages.id})::int`,
    })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .innerJoin(chatbots, eq(conversations.chatbotId, chatbots.id))
    .where(
      and(
        eq(chatbots.workspaceId, workspaceId),
        gte(messages.createdAt, rangeStart)
      )
    );

  // 3. Thống kê token theo ngày trong `days` ngày gần nhất
  const dailyRows = await db
    .select({
      date: sql<string>`to_char(date_trunc('day', ${usageLogs.createdAt} AT TIME ZONE 'UTC'), 'YYYY-MM-DD')`,
      tokens: sql<number>`coalesce(sum(${usageLogs.tokensUsed}), 0)::int`,
      requests: sql<number>`count(*)::int`,
    })
    .from(usageLogs)
    .where(
      and(
        eq(usageLogs.workspaceId, workspaceId),
        gte(usageLogs.createdAt, rangeStart)
      )
    )
    .groupBy(sql`date_trunc('day', ${usageLogs.createdAt} AT TIME ZONE 'UTC')`)
    .orderBy(sql`date_trunc('day', ${usageLogs.createdAt} AT TIME ZONE 'UTC')`);

  const dailyMap = new Map(dailyRows.map((r) => [r.date, r]));
  const dailyUsage: Array<{ date: string; tokens: number; requests: number }> = [];

  for (let i = 0; i < days; i++) {
    const d = new Date(rangeStart);
    d.setUTCDate(rangeStart.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    const found = dailyMap.get(key);
    dailyUsage.push({
      date: key,
      tokens: Number(found?.tokens ?? 0),
      requests: Number(found?.requests ?? 0),
    });
  }

  // 4. Mức tiêu thụ theo từng Chatbot trong tháng hiện tại
  const byChatbot = await db
    .select({
      chatbotId: chatbots.id,
      chatbotName: chatbots.name,
      modelName: chatbots.modelName,
      status: chatbots.status,
      tokensUsed: sql<number>`coalesce(sum(${usageLogs.tokensUsed}), 0)::int`,
      requestCount: sql<number>`count(${usageLogs.id})::int`,
    })
    .from(chatbots)
    .leftJoin(
      usageLogs,
      and(
        eq(usageLogs.chatbotId, chatbots.id),
        gte(usageLogs.createdAt, startOfMonth)
      )
    )
    .where(eq(chatbots.workspaceId, workspaceId))
    .groupBy(chatbots.id, chatbots.name, chatbots.modelName, chatbots.status)
    .orderBy(desc(sql`coalesce(sum(${usageLogs.tokensUsed}), 0)`));

  const memberActivityRows = await db
    .select({
      userId: conversations.assignedTo,
      fullName: users.fullName,
      email: users.email,
      handledConversations: sql<number>`count(distinct ${conversations.id})::int`,
      closedConversations: sql<number>`count(distinct case when ${conversations.status} = 'closed' then ${conversations.id} end)::int`,
      firstHandledAt: sql<string>`min(${conversations.handoffRequestedAt})`,
      lastHandledAt: sql<string>`max(coalesce(${conversations.endedAt}, ${conversations.handoffRequestedAt}))`,
    })
    .from(conversations)
    .innerJoin(chatbots, eq(conversations.chatbotId, chatbots.id))
    .innerJoin(users, eq(conversations.assignedTo, users.id))
    .where(
      and(
        eq(chatbots.workspaceId, workspaceId),
        gte(conversations.startedAt, rangeStart),
        sql`${conversations.assignedTo} is not null`
      )
    )
    .groupBy(conversations.assignedTo, users.fullName, users.email)
    .orderBy(desc(sql`count(distinct ${conversations.id})`));

  const memberReplyRows = await db
    .select({
      userId: messages.senderId,
      replyCount: sql<number>`count(${messages.id})::int`,
    })
    .from(messages)
    .innerJoin(conversations, eq(messages.conversationId, conversations.id))
    .innerJoin(chatbots, eq(conversations.chatbotId, chatbots.id))
    .where(
      and(
        eq(chatbots.workspaceId, workspaceId),
        gte(messages.createdAt, rangeStart),
        eq(messages.role, 'human')
      )
    )
    .groupBy(messages.senderId);

  const replyCountByUser = new Map(
    memberReplyRows.map((row) => [row.userId, Number(row.replyCount)])
  );
  const memberActivity = memberActivityRows.map((row) => ({
    userId: row.userId,
    fullName: row.fullName,
    email: row.email,
    handledConversations: Number(row.handledConversations),
    closedConversations: Number(row.closedConversations),
    replyCount: replyCountByUser.get(row.userId) ?? 0,
    firstHandledAt: row.firstHandledAt,
    lastHandledAt: row.lastHandledAt,
  }));

  const chatHistory = await db
    .select({
      conversationId: conversations.id,
      visitorId: conversations.visitorId,
      chatbotName: chatbots.name,
      status: conversations.status,
      assignedName: users.fullName,
      handoffRequestedAt: conversations.handoffRequestedAt,
      startedAt: conversations.startedAt,
      endedAt: conversations.endedAt,
    })
    .from(conversations)
    .innerJoin(chatbots, eq(conversations.chatbotId, chatbots.id))
    .leftJoin(users, eq(conversations.assignedTo, users.id))
    .where(
      and(
        eq(chatbots.workspaceId, workspaceId),
        gte(conversations.startedAt, rangeStart),
        sql`${conversations.status} <> 'bot'`
      )
    )
    .orderBy(desc(conversations.handoffRequestedAt), desc(conversations.startedAt));

  const monthlyTokensUsed = Number(monthUsage?.totalTokens ?? 0);

  return {
    quota: {
      plan: ws.plan,
      monthlyTokensUsed,
      monthlyTokenLimit: ws.monthlyTokenLimit,
      usagePercent:
        ws.monthlyTokenLimit > 0
          ? Math.min(100, Math.round((monthlyTokensUsed / ws.monthlyTokenLimit) * 1000) / 10)
          : 0,
    },
    summary: {
      days,
      monthlyRequests: Number(monthUsage?.requestCount ?? 0),
      totalConversations: Number(convStats?.totalConversations ?? 0),
      totalMessages: Number(msgStats?.totalMessages ?? 0),
    },
    dailyUsage,
    byChatbot,
    memberActivity,
    chatHistory,
  };
}