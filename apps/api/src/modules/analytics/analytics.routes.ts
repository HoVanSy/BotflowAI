import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { getWorkspaceAnalytics } from './analytics.service.js';

const querySchema = z.object({
  workspaceId: z.string().uuid(),
  days: z.coerce.number().int().min(7).max(90).default(14),
});

export default async function analyticsRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /api/v1/analytics?workspaceId=...&days=14
  fastify.get('/', async (request, reply) => {
    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    await fastify.requireWorkspaceRole(parsed.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
      'editor',
      'member',
    ]);

    const data = await getWorkspaceAnalytics(parsed.data.workspaceId, parsed.data.days);
    return reply.send(data);
  });
}