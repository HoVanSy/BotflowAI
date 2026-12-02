import { z } from 'zod';
import type { FastifyInstance } from 'fastify';
import { listUserWorkspaces } from '../workspaces/workspaces.service.js';
import {
  createKnowledgeBase,
  ingestRawTextDocument,
  ingestWebsiteDocument,
  listDocumentsInWorkspace,
  listKnowledgeBases,
  searchSimilarChunks,
} from './rag.service.js';

const uuidSchema = z.string().uuid();

const createKbSchema = z.object({
  workspaceId: uuidSchema,
  chatbotId: uuidSchema,
  name: z.string().min(1).max(255),
  description: z.string().max(1000).nullable().optional(),
});

const ingestTextSchema = z.object({
  workspaceId: uuidSchema,
  chatbotId: uuidSchema,
  knowledgeBaseId: uuidSchema,
  filename: z.string().min(1).max(255),
  content: z.string().min(1).max(200_000),
});

const ingestWebsiteSchema = z.object({
  workspaceId: uuidSchema,
  chatbotId: uuidSchema,
  knowledgeBaseId: uuidSchema,
  url: z.string().url().max(2048),
});

const searchSchema = z.object({
  workspaceId: uuidSchema,
  chatbotId: uuidSchema,
  query: z.string().min(1).max(2000),
  limit: z.number().int().min(1).max(20).optional(),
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

export default async function knowledgeRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', fastify.authenticate);

  // GET /api/v1/knowledge/bases?workspaceId=...&chatbotId=...
  fastify.get('/bases', async (request, reply) => {
    const q = z
      .object({
        workspaceId: uuidSchema.optional(),
        chatbotId: uuidSchema.optional(),
      })
      .safeParse(request.query);
    if (!q.success) {
      return reply.code(400).send({ error: 'ValidationError', details: q.error.flatten() });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'member']);

    const bases = await listKnowledgeBases(workspaceId, q.data.chatbotId);
    return reply.send({ knowledgeBases: bases });
  });

  // POST /api/v1/knowledge/bases
  fastify.post('/bases', async (request, reply) => {
    const parsed = createKbSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    await fastify.requireWorkspaceRole(parsed.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
      'editor',
    ]);
    const kb = await createKnowledgeBase(parsed.data);
    return reply.code(201).send({ knowledgeBase: kb });
  });

  // POST /api/v1/knowledge/documents/text
  fastify.post('/documents/text', async (request, reply) => {
    const parsed = ingestTextSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    await fastify.requireWorkspaceRole(parsed.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
      'editor',
    ]);
    const doc = await ingestRawTextDocument(parsed.data);
    return reply.code(202).send({ document: doc, queued: true });
  });

  fastify.post('/documents/url', async (request, reply) => {
    const parsed = ingestWebsiteSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    await fastify.requireWorkspaceRole(parsed.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
      'editor',
    ]);
    const doc = await ingestWebsiteDocument(parsed.data);
    return reply.code(202).send({ document: doc, queued: true });
  });

  // GET /api/v1/knowledge/documents?workspaceId=...&knowledgeBaseId=...
  fastify.get('/documents', async (request, reply) => {
    const q = z
      .object({
        workspaceId: uuidSchema.optional(),
        knowledgeBaseId: uuidSchema.optional(),
      })
      .safeParse(request.query);
    if (!q.success) {
      return reply.code(400).send({ error: 'ValidationError', details: q.error.flatten() });
    }

    const workspaceId = await resolveWorkspaceId(
      request.user.sub,
      q.data.workspaceId,
      request.headers['x-workspace-id']
    );
    await fastify.requireWorkspaceRole(workspaceId, request.user.sub, ['owner', 'admin', 'member']);

    const docs = await listDocumentsInWorkspace(workspaceId, q.data.knowledgeBaseId);
    return reply.send({ documents: docs });
  });

  // POST /api/v1/knowledge/search
  fastify.post('/search', async (request, reply) => {
    const parsed = searchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    await fastify.requireWorkspaceRole(parsed.data.workspaceId, request.user.sub, [
      'owner',
      'admin',
      'member',
    ]);
    const results = await searchSimilarChunks(parsed.data);
    return reply.send({ results });
  });
}