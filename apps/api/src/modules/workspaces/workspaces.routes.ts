import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { createWorkspace, listUserWorkspaces } from './workspaces.service.js';

const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(255),
});

export default async function workspacesRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  fastify.get('/', async (request, reply) => {
    const items = await listUserWorkspaces(request.user.sub);
    return reply.send({ workspaces: items });
  });

  fastify.post('/', async (request, reply) => {
    const parsed = createWorkspaceSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    const ws = await createWorkspace(request.user.sub, parsed.data);
    return reply.code(201).send({ workspace: ws });
  });
}