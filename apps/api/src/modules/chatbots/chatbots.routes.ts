import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { listUserWorkspaces } from '../workspaces/workspaces.service.js';
import { assertChatbotCreationQuota } from '../billing/billing.service.js';
import {
  addChatbotDomain,
  createChatbot,
  deleteChatbotInWorkspace,
  getChatbotInWorkspace,
  listChatbotDomains,
  listChatbotsByWorkspace,
  removeChatbotDomain,
  updateChatbotInWorkspace,
} from './chatbots.service.js';



const uuidSchema = z.string().uuid();

const widgetConfigSchema = z
  .object({
    themeColor: z.string().max(32).optional(),
    position: z.enum(['bottom-right', 'bottom-left']).optional(),
    launcherIcon: z.enum(['chat', 'bot', 'headphones', 'sparkles']).optional(),
    welcomeMessage: z.string().max(500).optional(),
    placeholder: z.string().max(200).optional(),
    botTitle: z.string().max(100).optional(),
    showBranding: z.boolean().optional(),
  })
  .optional();


const createChatbotSchema = z.object({
  workspaceId: uuidSchema,
  name: z.string().min(1).max(255),
  description: z.string().max(1000).nullable().optional(),
  systemPrompt: z.string().max(10000).optional(),
  modelName: z.string().max(100).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(64).max(8192).optional(),
  widgetConfig: widgetConfigSchema,
});

const updateChatbotSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).nullable().optional(),
  systemPrompt: z.string().max(10000).optional(),
  modelName: z.string().max(100).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(64).max(8192).optional(),
  widgetConfig: widgetConfigSchema,
});

async function resolveWorkspaceId(
  userId: string,
  explicitWorkspaceId?: string,
  headerWorkspaceId?: string | string[]
): Promise<string> {
  const candidate =
    explicitWorkspaceId ||
    (Array.isArray(headerWorkspaceId) ? headerWorkspaceId[0] : headerWorkspaceId);
  if (candidate) return uuidSchema.parse(candidate);

  const wsList = await listUserWorkspaces(userId);
  if (wsList.length === 0) {
    const err = new Error('No workspace found for current user') as Error & {
      statusCode?: number;
    };
    err.statusCode = 400;
    throw err;
  }
  return wsList[0].id;
}

export default async function chatbotsRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /api/v1/chatbots?workspaceId=...
  fastify.get('/', async (request, reply) => {
    const q = z.object({ workspaceId: uuidSchema.optional() }).safeParse(request.query);
    if (!q.success) {
      return reply.code(400).send({ error: 'ValidationError', details: q.error.flatten() });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'member']);

    const bots = await listChatbotsByWorkspace(workspaceId);
    return reply.send({ chatbots: bots });
  });

  // POST /api/v1/chatbots
  fastify.post('/', async (request, reply) => {
    const parsed = createChatbotSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    await fastify.requireWorkspaceRole(parsed.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
      'editor',
    ]);
    await assertChatbotCreationQuota(parsed.data.workspaceId);
    const bot = await createChatbot({ ...parsed.data, createdBy: request.user.sub });
    return reply.code(201).send({ chatbot: bot });
  });

  // GET /api/v1/chatbots/:chatbotId?workspaceId=...
  fastify.get('/:chatbotId', async (request, reply) => {
    const params = z.object({ chatbotId: uuidSchema }).safeParse(request.params);
    const q = z.object({ workspaceId: uuidSchema.optional() }).safeParse(request.query);
    if (!params.success || !q.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'member']);

    const bot = await getChatbotInWorkspace(params.data.chatbotId, workspaceId);
    return reply.send({ chatbot: bot });
  });

  // PATCH /api/v1/chatbots/:chatbotId
  fastify.patch('/:chatbotId', async (request, reply) => {
    const params = z.object({ chatbotId: uuidSchema }).safeParse(request.params);
    const q = z.object({ workspaceId: uuidSchema.optional() }).safeParse(request.query);
    const body = updateChatbotSchema.safeParse(request.body);
    if (!params.success || !q.success || !body.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'editor']);

    const bot = await updateChatbotInWorkspace(params.data.chatbotId, workspaceId, body.data);
    return reply.send({ chatbot: bot });
  });

  // DELETE /api/v1/chatbots/:chatbotId
  fastify.delete('/:chatbotId', async (request, reply) => {
    const params = z.object({ chatbotId: uuidSchema }).safeParse(request.params);
    const q = z.object({ workspaceId: uuidSchema.optional() }).safeParse(request.query);
    if (!params.success || !q.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'editor']);

    await deleteChatbotInWorkspace(params.data.chatbotId, workspaceId);
    return reply.send({ deleted: true });
  });

  // GET /api/v1/chatbots/:chatbotId/domains
  fastify.get('/:chatbotId/domains', async (request, reply) => {
    const params = z.object({ chatbotId: uuidSchema }).safeParse(request.params);
    const q = z.object({ workspaceId: uuidSchema.optional() }).safeParse(request.query);
    if (!params.success || !q.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'member']);

    const domains = await listChatbotDomains(params.data.chatbotId, workspaceId);
    return reply.send({ domains });
  });

  // POST /api/v1/chatbots/:chatbotId/domains
  fastify.post('/:chatbotId/domains', async (request, reply) => {
    const params = z.object({ chatbotId: uuidSchema }).safeParse(request.params);
    const q = z.object({ workspaceId: uuidSchema.optional() }).safeParse(request.query);
    const body = z.object({ domain: z.string().min(1).max(255) }).safeParse(request.body);
    if (!params.success || !q.success || !body.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'editor']);

    const domain = await addChatbotDomain(params.data.chatbotId, workspaceId, body.data.domain);
    return reply.code(201).send({ domain });
  });

  // DELETE /api/v1/chatbots/:chatbotId/domains/:domainId
  fastify.delete('/:chatbotId/domains/:domainId', async (request, reply) => {
    const params = z
      .object({ chatbotId: uuidSchema, domainId: uuidSchema })
      .safeParse(request.params);
    const q = z.object({ workspaceId: uuidSchema.optional() }).safeParse(request.query);
    if (!params.success || !q.success) {
      return reply.code(400).send({ error: 'ValidationError' });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'editor']);

    await removeChatbotDomain(params.data.chatbotId, workspaceId, params.data.domainId);
    return reply.send({ deleted: true });
  });
}