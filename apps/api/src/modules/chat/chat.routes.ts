import { z } from 'zod';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  assertWidgetDomainAllowed,
  claimConversation,
  getConversationMessages,
  getPublicConversationMessages,
  listWorkspaceConversations,
  replyAsHuman,
  requestHumanHandoff,
  returnConversationToAi,
  saveVisitorMessage,
  getPublicWidgetConfig,
  streamRagReply,
} from './chat.service.js';

const widgetMessageRateLimitOptions = {
  max: 15,
  timeWindow: 60_000,
};

function getWidgetOriginHeader(request: FastifyRequest): string | undefined {
  return (
    (typeof request.headers.origin === 'string' && request.headers.origin) ||
    (typeof request.headers.referer === 'string' && request.headers.referer) ||
    undefined
  );
}

const streamChatSchema = z.object({
  chatbotId: z.string().uuid(),
  sessionId: z.string().min(1).max(255).default('default-session'),
  message: z.string().min(1).max(8000),
});

function writeSseEvent(
  reply: { raw: import('node:http').ServerResponse },
  event: string,
  data: unknown
) {
  reply.raw.write(`event: ${event}\n`);
  reply.raw.write(`data: ${JSON.stringify(data)}\n\n`);
}

export default async function chatRoutes(fastify: FastifyInstance) {
  const widgetMessageRateLimit = fastify.rateLimit(widgetMessageRateLimitOptions);

  // CORS for these public routes is handled globally by @fastify/cors in server.ts.
  // Only the hijacked SSE response below needs its own header, because reply.hijack()
  // bypasses the normal Fastify reply pipeline.

  // GET /api/v1/chat/widget-config/:chatbotId
  fastify.get('/widget-config/:chatbotId', async (request, reply) => {
    const params = z.object({ chatbotId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const config = await getPublicWidgetConfig(
      params.data.chatbotId,
      getWidgetOriginHeader(request)
    );
    return reply.send(config);
  });

  // POST /api/v1/chat/handoff
  fastify.post('/handoff', async (request, reply) => {
    const parsed = z
      .object({
        chatbotId: z.string().uuid(),
        sessionId: z.string().min(1).max(255),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }
    await assertWidgetDomainAllowed(
      parsed.data.chatbotId,
      getWidgetOriginHeader(request)
    );
    const result = await requestHumanHandoff(
      parsed.data.chatbotId,
      parsed.data.sessionId
    );
    return reply.send(result);
  });

  fastify.post(
    '/visitor-message',
    { preHandler: widgetMessageRateLimit },
    async (request, reply) => {
      const parsed = z
        .object({
          chatbotId: z.string().uuid(),
          sessionId: z.string().min(1).max(255),
          content: z.string().min(1).max(8000),
        })
        .safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError' });
      }
      await assertWidgetDomainAllowed(
        parsed.data.chatbotId,
        getWidgetOriginHeader(request)
      );
      const message = await saveVisitorMessage(
        parsed.data.chatbotId,
        parsed.data.sessionId,
        parsed.data.content
      );
      return reply.code(201).send({ message });
    }
  );

  fastify.post('/back-to-ai', async (request, reply) => {
    const parsed = z
      .object({
        chatbotId: z.string().uuid(),
        sessionId: z.string().min(1).max(255),
      })
      .safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }
    await assertWidgetDomainAllowed(
      parsed.data.chatbotId,
      getWidgetOriginHeader(request)
    );
    const conversation = await returnConversationToAi(
      parsed.data.chatbotId,
      parsed.data.sessionId
    );
    return reply.send({ conversation });
  });

  // GET /api/v1/chat/public-messages/:chatbotId?sessionId=...
  fastify.get('/public-messages/:chatbotId', async (request, reply) => {
    const params = z
      .object({ chatbotId: z.string().uuid() })
      .safeParse(request.params);
    const query = z
      .object({ sessionId: z.string().min(1).max(255) })
      .safeParse(request.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }
    await assertWidgetDomainAllowed(
      params.data.chatbotId,
      getWidgetOriginHeader(request)
    );
    const messages = await getPublicConversationMessages(
      params.data.chatbotId,
      query.data.sessionId
    );
    return reply.send({ messages });
  });

  // Inbox protected routes
  fastify.get(
    '/inbox',
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const query = z
        .object({
          workspaceId: z.string().uuid(),
          status: z.enum(['bot', 'waiting_human', 'human', 'closed']).optional(),
        })
        .safeParse(request.query);
      if (!query.success) {
        return reply.code(400).send({ error: 'ValidationError' });
      }

      await fastify.requireWorkspaceRole(
        query.data.workspaceId,
        request.user.sub,
        ['owner', 'admin', 'editor', 'member']
      );
      const conversations = await listWorkspaceConversations(
        query.data.workspaceId,
        query.data.status
      );
      return reply.send({ conversations });
    }
  );

  fastify.get(
    '/conversations/:conversationId/messages',
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const params = z
        .object({ conversationId: z.string().uuid() })
        .safeParse(request.params);
      const query = z.object({ workspaceId: z.string().uuid() }).safeParse(request.query);
      if (!params.success || !query.success) {
        return reply.code(400).send({ error: 'ValidationError' });
      }

      await fastify.requireWorkspaceRole(
        query.data.workspaceId,
        request.user.sub,
        ['owner', 'admin', 'editor', 'member']
      );
      const messages = await getConversationMessages(
        params.data.conversationId,
        query.data.workspaceId
      );
      return reply.send({ messages });
    }
  );

  fastify.post(
    '/conversations/:conversationId/claim',
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const params = z
        .object({ conversationId: z.string().uuid() })
        .safeParse(request.params);
      const body = z.object({ workspaceId: z.string().uuid() }).safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: 'ValidationError' });
      }
      await fastify.requireWorkspaceRole(
        body.data.workspaceId,
        request.user.sub,
        ['owner', 'admin', 'editor', 'member']
      );
      const conversation = await claimConversation(
        params.data.conversationId,
        body.data.workspaceId,
        request.user.sub
      );
      return reply.send({ conversation });
    }
  );

  fastify.post(
    '/conversations/:conversationId/reply',
    { onRequest: [fastify.authenticate] },
    async (request, reply) => {
      const params = z
        .object({ conversationId: z.string().uuid() })
        .safeParse(request.params);
      const body = z
        .object({
          workspaceId: z.string().uuid(),
          content: z.string().min(1).max(8000),
        })
        .safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: 'ValidationError' });
      }
      await fastify.requireWorkspaceRole(
        body.data.workspaceId,
        request.user.sub,
        ['owner', 'admin', 'editor', 'member']
      );
      const message = await replyAsHuman(
        params.data.conversationId,
        body.data.workspaceId,
        request.user.sub,
        body.data.content
      );
      return reply.code(201).send({ message });
    }
  );

  // POST /api/v1/chat/stream
  fastify.post(
    '/stream',
    { preHandler: widgetMessageRateLimit },
    async (request, reply) => {
      const parsed = streamChatSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'ValidationError',
          details: parsed.error.flatten(),
        });
      }

      const originHeader = getWidgetOriginHeader(request);
      await assertWidgetDomainAllowed(parsed.data.chatbotId, originHeader);

      reply.hijack();
      reply.raw.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        'Access-Control-Allow-Origin': request.headers.origin || '*',
        Vary: 'Origin',
      });

      try {
        const meta = await streamRagReply({
          chatbotId: parsed.data.chatbotId,
          sessionId: parsed.data.sessionId,
          message: parsed.data.message,
          onToken: (token: string) => {
            writeSseEvent(reply, 'token', { text: token });
          },
        });

        writeSseEvent(reply, 'done', meta);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Streaming failed';
        writeSseEvent(reply, 'error', { message });
      } finally {
        reply.raw.end();
      }
    }
  );
}