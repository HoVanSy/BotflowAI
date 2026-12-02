import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { changeWorkspacePlan, listAvailablePlans } from './billing.service.js';

export default async function billingRoutes(fastify: FastifyInstance) {
  // GET /api/v1/billing/plans (Công khai để hiển thị bảng giá)
  fastify.get('/plans', async (_request, reply) => {
    return reply.send({ plans: listAvailablePlans() });
  });

  // POST /api/v1/billing/subscribe (Chỉ Owner của Workspace được đổi gói)
  fastify.post(
    '/subscribe',
    { preHandler: [fastify.authenticate] },
    async (request, reply) => {
      const body = z
        .object({
          workspaceId: z.string().uuid(),
          planId: z.enum(['free', 'basic', 'standard', 'edition', 'premium']),
        })
        .safeParse(request.body);

      if (!body.success) {
        return reply.code(400).send({ error: 'ValidationError', details: body.error.flatten() });
      }

      await fastify.requireWorkspaceRole(body.data.workspaceId, request.user.sub, ['owner']);

      const result = await changeWorkspacePlan(body.data.workspaceId, body.data.planId);
      return reply.send(result);
    }
  );
}