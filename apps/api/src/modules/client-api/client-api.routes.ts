import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { authenticateChatbotApiKey } from '../api-keys/api-keys.service.js';
import { streamRagReply } from '../chat/chat.service.js';

const chatRequestSchema = z.object({
  message: z.string().trim().min(1).max(8000),
  visitorId: z.string().trim().min(1).max(255).optional(),
});

function getApiKey(request: {
  headers: { authorization?: string; 'x-api-key'?: string };
}): string | null {
  const headerKey = request.headers['x-api-key'];
  if (typeof headerKey === 'string') return headerKey;

  const authorization = request.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) return null;
  return authorization.slice('Bearer '.length);
}

export default async function clientApiRoutes(fastify: FastifyInstance) {
  const messageRateLimit = fastify.rateLimit({ max: 15, timeWindow: 60_000 });

  fastify.post('/chat', { preHandler: messageRateLimit }, async (request, reply) => {
    const parsed = chatRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    const secret = getApiKey(request);
    const key = secret ? await authenticateChatbotApiKey(secret) : null;
    if (!key) {
      return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid API key' });
    }

    let answer = '';
    const result = await streamRagReply({
      chatbotId: key.chatbotId,
      sessionId: parsed.data.visitorId ?? `api-${randomUUID()}`,
      message: parsed.data.message,
      onToken: (token) => {
        answer += token;
      },
    });

    return reply.send({ answer, ...result });
  });
}
