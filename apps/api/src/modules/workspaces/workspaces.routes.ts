import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import {
  createWorkspace,
  deleteWorkspace,
  inviteWorkspaceMember,
  listUserWorkspaces,
  listWorkspaceMembers,
  removeWorkspaceMember,
  updateWorkspaceMemberRole,
  updateWorkspaceName,
} from './workspaces.service.js';

const uuidSchema = z.string().uuid();

const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(255),
});

const inviteMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['admin', 'editor', 'member']).default('member'),
});

const updateRoleSchema = z.object({
  role: z.enum(['admin', 'editor', 'member']),
});

export default async function workspacesRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /api/v1/workspaces
  fastify.get('/', async (request, reply) => {
    const items = await listUserWorkspaces(request.user.sub);
    return reply.send({ workspaces: items });
  });

  // POST /api/v1/workspaces
  fastify.post('/', async (request, reply) => {
    const parsed = createWorkspaceSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    const ws = await createWorkspace(request.user.sub, parsed.data);
    return reply.code(201).send({ workspace: ws });
  });

  // PATCH /api/v1/workspaces/:workspaceId
  fastify.patch('/:workspaceId', async (request, reply) => {
    const params = z.object({ workspaceId: uuidSchema }).safeParse(request.params);
    const body = createWorkspaceSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(params.data.workspaceId, request.user.sub, ['owner', 'admin']);
    const updated = await updateWorkspaceName(params.data.workspaceId, body.data.name);
    return reply.send({ workspace: updated });
  });

  // DELETE /api/v1/workspaces/:workspaceId
  fastify.delete('/:workspaceId', async (request, reply) => {
    const params = z.object({ workspaceId: uuidSchema }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(params.data.workspaceId, request.user.sub, ['owner']);
    await deleteWorkspace(params.data.workspaceId, request.user.sub);
    return reply.send({ deleted: true });
  });

  // GET /api/v1/workspaces/:workspaceId/members
  fastify.get('/:workspaceId/members', async (request, reply) => {
    const params = z.object({ workspaceId: uuidSchema }).safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(params.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
      'member',
    ]);
    const members = await listWorkspaceMembers(params.data.workspaceId);
    return reply.send({ members });
  });

  // POST /api/v1/workspaces/:workspaceId/members
  fastify.post('/:workspaceId/members', async (request, reply) => {
    const params = z.object({ workspaceId: uuidSchema }).safeParse(request.params);
    const body = inviteMemberSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(params.data.workspaceId, request.user.sub, ['owner', 'admin']);
    const member = await inviteWorkspaceMember(
      params.data.workspaceId,
      body.data.email,
      body.data.role
    );
    return reply.code(201).send({ member });
  });

  // PATCH /api/v1/workspaces/:workspaceId/members/:userId
  fastify.patch('/:workspaceId/members/:userId', async (request, reply) => {
    const params = z
      .object({ workspaceId: uuidSchema, userId: uuidSchema })
      .safeParse(request.params);
    const body = updateRoleSchema.safeParse(request.body);
    if (!params.success || !body.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(params.data.workspaceId, request.user.sub, ['owner', 'admin']);
    const updated = await updateWorkspaceMemberRole(
      params.data.workspaceId,
      params.data.userId,
      body.data.role
    );
    return reply.send({ member: updated });
  });

  // DELETE /api/v1/workspaces/:workspaceId/members/:userId
  fastify.delete('/:workspaceId/members/:userId', async (request, reply) => {
    const params = z
      .object({ workspaceId: uuidSchema, userId: uuidSchema })
      .safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    await fastify.requireWorkspaceRole(params.data.workspaceId, request.user.sub, ['owner', 'admin']);
    await removeWorkspaceMember(params.data.workspaceId, params.data.userId);
    return reply.send({ deleted: true });
  });
}