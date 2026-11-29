import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { getPublicWidgetConfig, streamRagReply } from './chat.service.js';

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
  // CORS for these public routes is handled globally by @fastify/cors in server.ts.
  // Only the hijacked SSE response below needs its own header, because reply.hijack()
  // bypasses the normal Fastify reply pipeline.

  // GET /api/v1/chat/widget-config/:chatbotId
  fastify.get('/widget-config/:chatbotId', async (request, reply) => {
    const params = z.object({ chatbotId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const originHeader =
      (typeof request.headers.origin === 'string' && request.headers.origin) ||
      (typeof request.headers.referer === 'string' && request.headers.referer) ||
      undefined;

    const config = await getPublicWidgetConfig(params.data.chatbotId, originHeader);
    return reply.send(config);
  });

  // POST /api/v1/chat/stream
  fastify.post('/stream', async (request, reply) => {
    const parsed = streamChatSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'ValidationError',
        details: parsed.error.flatten(),
      });
    }

    const originHeader =
      (typeof request.headers.origin === 'string' && request.headers.origin) ||
      (typeof request.headers.referer === 'string' && request.headers.referer) ||
      undefined;

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': request.headers.origin || '*',
    });

    try {
      const meta = await streamRagReply({
        chatbotId: parsed.data.chatbotId,
        sessionId: parsed.data.sessionId,
        message: parsed.data.message,
        originHeader,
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
  });
}