import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import {
  createChatbotApiKey,
  listChatbotApiKeys,
  revokeChatbotApiKey,
} from './api-keys.service.js';

const uuidSchema = z.string().uuid();

export default async function apiKeysRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  fastify.get('/:chatbotId/api-keys', async (request, reply) => {
    const params = z.object({ chatbotId: uuidSchema }).safeParse(request.params);
    const query = z.object({ workspaceId: uuidSchema }).safeParse(request.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(query.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
    ]);
    const apiKeys = await listChatbotApiKeys(params.data.chatbotId, query.data.workspaceId);
    return reply.send({ apiKeys });
  });

  fastify.post('/:chatbotId/api-keys', async (request, reply) => {
    const params = z.object({ chatbotId: uuidSchema }).safeParse(request.params);
    const body = z
      .object({
        workspaceId: uuidSchema,
        name: z.string().trim().min(1).max(100),
      })
      .safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(body.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
    ]);
    const apiKey = await createChatbotApiKey({
      chatbotId: params.data.chatbotId,
      workspaceId: body.data.workspaceId,
      userId: request.user.sub,
      name: body.data.name,
    });
    return reply.code(201).send({ apiKey });
  });

  fastify.delete('/:chatbotId/api-keys/:apiKeyId', async (request, reply) => {
    const params = z
      .object({ chatbotId: uuidSchema, apiKeyId: uuidSchema })
      .safeParse(request.params);
    const query = z.object({ workspaceId: uuidSchema }).safeParse(request.query);
    if (!params.success || !query.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(query.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
    ]);
    const result = await revokeChatbotApiKey(
      params.data.chatbotId,
      query.data.workspaceId,
      params.data.apiKeyId
    );
    return reply.send({ apiKey: result });
  });
}
