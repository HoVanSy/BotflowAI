import { Queue, Worker, type Job } from 'bullmq';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import {
  chatbots,
  documentChunks,
  documents,
  knowledgeBases,
  usageLogs,
} from '../../db/schema.js';
import { assertWorkspaceTokenQuota } from '../analytics/analytics.service.js';
import { getChatbotInWorkspace, listChatbotsByWorkspace } from '../chatbots/chatbots.service.js';
import { chunkText, estimateTokens } from './chunker.js';
import { EMBEDDING_MODEL, embedSingleText, embedTextsBatch } from './embeddings.js';
import { crawlWebsite, validateWebsiteUrl } from './website-crawler.js';
import { formatDocumentProcessingError } from './document-errors.js';

export const RAG_QUEUE_NAME = 'rag-document-processing';

export interface ProcessDocumentJobData {
  documentId: string;
  workspaceId: string;
  chatbotId: string;
  rawContent?: string;
  sourceUrl?: string;
}

function getRedisConnectionOptions() {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const parsed = new URL(redisUrl);
  return {
    host: parsed.hostname || '127.0.0.1',
    port: Number(parsed.port || 6379),
    password: parsed.password || undefined,
    maxRetriesPerRequest: null as null,
  };
}

let ragQueueInstance: Queue<ProcessDocumentJobData> | null = null;
let ragWorkerInstance: Worker<ProcessDocumentJobData> | null = null;

export function getRagQueue(): Queue<ProcessDocumentJobData> {
  if (!ragQueueInstance) {
    ragQueueInstance = new Queue<ProcessDocumentJobData>(RAG_QUEUE_NAME, {
      connection: getRedisConnectionOptions(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 200 },
      },
    });
  }
  return ragQueueInstance;
}

async function runDocumentIngestion(job: Job<ProcessDocumentJobData>) {
  const { documentId, workspaceId, chatbotId, sourceUrl } = job.data;

  await db
    .update(documents)
    .set({ status: 'processing', errorMessage: null, updatedAt: new Date() })
    .where(eq(documents.id, documentId));

  try {
    const rawContent = sourceUrl
      ? (await crawlWebsite(sourceUrl)).text
      : job.data.rawContent;
    if (!rawContent) {
      throw new Error('Document job has no text or website source');
    }

    const chunks = chunkText(rawContent);
    if (chunks.length === 0) {
      throw new Error('Document content is empty after text normalization');
    }

    const totalTokens = chunks.reduce((total, chunk) => total + chunk.tokenCount, 0);
    await assertWorkspaceTokenQuota(workspaceId, totalTokens);

    await db
      .update(documents)
      .set({
        rawText: rawContent,
        sizeBytes: Buffer.byteLength(rawContent, 'utf8'),
        updatedAt: new Date(),
      })
      .where(eq(documents.id, documentId));

    const vectors = await embedTextsBatch(
      chunks.map((c) => c.content),
      { workspaceId, chatbotId, documentId }
    );

    await db.transaction(async (tx) => {
      await tx.delete(documentChunks).where(eq(documentChunks.documentId, documentId));

      await tx.insert(documentChunks).values(
        chunks.map((chunk, idx) => ({
          chatbotId,
          documentId,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          embedding: `[${vectors[idx].join(',')}]`,
        }))
      );

      await tx
        .update(documents)
        .set({
          status: 'ready',
          errorMessage: null,
          updatedAt: new Date(),
        })
        .where(eq(documents.id, documentId));
    });
  } catch (error) {
    await db
      .update(documents)
      .set({
        status: 'error',
        errorMessage: formatDocumentProcessingError(error),
        updatedAt: new Date(),
      })
      .where(eq(documents.id, documentId));
    throw error;
  }
}

export function startRagWorker() {
  if (ragWorkerInstance) return ragWorkerInstance;

  void (async () => {
    try {
      await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`);
      await db.execute(
        sql`ALTER TABLE document_chunks ALTER COLUMN embedding TYPE vector(768) USING embedding::vector`
      );
    } catch (err) {
      console.warn('[RAG] pgvector column check:', err instanceof Error ? err.message : err);
    }
  })();

  ragWorkerInstance = new Worker<ProcessDocumentJobData>(
    RAG_QUEUE_NAME,
    runDocumentIngestion,
    {
      connection: getRedisConnectionOptions(),
      concurrency: 2,
    }
  );

  ragWorkerInstance.on('failed', (job, err) => {
    console.error(`[RAG Worker] Job ${job?.id} failed:`, err.message);
  });

  return ragWorkerInstance;
}

export async function createKnowledgeBase(input: {
  workspaceId: string;
  chatbotId: string;
  name: string;
  description?: string | null;
}) {
  await getChatbotInWorkspace(input.chatbotId, input.workspaceId);

  const [kb] = await db
    .insert(knowledgeBases)
    .values({
      chatbotId: input.chatbotId,
      name: input.name.trim(),
      status: 'ready',
    })
    .returning();

  return kb;
}

export async function listKnowledgeBases(workspaceId: string, chatbotId?: string) {
  if (chatbotId) {
    await getChatbotInWorkspace(chatbotId, workspaceId);
    return await db
      .select()
      .from(knowledgeBases)
      .where(eq(knowledgeBases.chatbotId, chatbotId))
      .orderBy(desc(knowledgeBases.createdAt));
  }

  const bots = await listChatbotsByWorkspace(workspaceId);
  const allBases = [];
  for (const bot of bots) {
    const items = await db
      .select()
      .from(knowledgeBases)
      .where(eq(knowledgeBases.chatbotId, bot.id))
      .orderBy(desc(knowledgeBases.createdAt));
    allBases.push(...items);
  }
  return allBases;
}

export async function ingestRawTextDocument(input: {
  workspaceId: string;
  chatbotId: string;
  knowledgeBaseId: string;
  filename: string;
  content: string;
}) {
  await getChatbotInWorkspace(input.chatbotId, input.workspaceId);
  const expectedEmbeddingTokens = chunkText(input.content).reduce(
    (total, chunk) => total + chunk.tokenCount,
    0
  );
  await assertWorkspaceTokenQuota(input.workspaceId, expectedEmbeddingTokens);

  const [kb] = await db
    .select()
    .from(knowledgeBases)
    .where(
      and(
        eq(knowledgeBases.id, input.knowledgeBaseId),
        eq(knowledgeBases.chatbotId, input.chatbotId)
      )
    )
    .limit(1);

  if (!kb) {
    const err = new Error('Knowledge base not found for this chatbot/workspace') as Error & {
      statusCode?: number;
    };
    err.statusCode = 404;
    throw err;
  }

  const [doc] = await db
    .insert(documents)
    .values({
      knowledgeBaseId: input.knowledgeBaseId,
      name: input.filename.trim(),
      rawText: input.content,
      status: 'pending',
    })
    .returning();

  const queue = getRagQueue();
  await queue.add('process-document', {
    documentId: doc.id,
    workspaceId: input.workspaceId,
    chatbotId: input.chatbotId,
    rawContent: input.content,
  });

  return doc;
}

export async function ingestWebsiteDocument(input: {
  workspaceId: string;
  chatbotId: string;
  knowledgeBaseId: string;
  url: string;
}) {
  await getChatbotInWorkspace(input.chatbotId, input.workspaceId);
  const sourceUrl = await validateWebsiteUrl(input.url);
  await assertWorkspaceTokenQuota(input.workspaceId, 1);

  const [kb] = await db
    .select()
    .from(knowledgeBases)
    .where(
      and(
        eq(knowledgeBases.id, input.knowledgeBaseId),
        eq(knowledgeBases.chatbotId, input.chatbotId)
      )
    )
    .limit(1);

  if (!kb) {
    const err = new Error('Knowledge base not found for this chatbot/workspace') as Error & {
      statusCode?: number;
    };
    err.statusCode = 404;
    throw err;
  }

  const sourceName = `${sourceUrl.hostname}${sourceUrl.pathname === '/' ? '' : sourceUrl.pathname}`;
  const [doc] = await db
    .insert(documents)
    .values({
      knowledgeBaseId: input.knowledgeBaseId,
      name: sourceName.slice(0, 255),
      sourceUrl: sourceUrl.href,
      status: 'pending',
    })
    .returning();

  const queue = getRagQueue();
  await queue.add('crawl-website', {
    documentId: doc.id,
    workspaceId: input.workspaceId,
    chatbotId: input.chatbotId,
    sourceUrl: sourceUrl.href,
  });

  return doc;
}

export async function listDocumentsInWorkspace(workspaceId: string, knowledgeBaseId?: string) {
  if (knowledgeBaseId) {
    const [kb] = await db
      .select()
      .from(knowledgeBases)
      .where(eq(knowledgeBases.id, knowledgeBaseId))
      .limit(1);

    if (kb) {
      await getChatbotInWorkspace(kb.chatbotId, workspaceId);
    }

    return await db
      .select()
      .from(documents)
      .where(eq(documents.knowledgeBaseId, knowledgeBaseId))
      .orderBy(desc(documents.createdAt));
  }

  const bases = await listKnowledgeBases(workspaceId);
  const allDocs = [];
  for (const kb of bases) {
    const items = await db
      .select()
      .from(documents)
      .where(eq(documents.knowledgeBaseId, kb.id))
      .orderBy(desc(documents.createdAt));
    allDocs.push(...items);
  }
  return allDocs;
}

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  filename: string;
  chunkIndex: number;
  content: string;
  distance: number;
  similarity: number;
}

export async function searchSimilarChunks(input: {
  workspaceId: string;
  chatbotId: string;
  query: string;
  limit?: number;
}): Promise<RetrievedChunk[]> {
  await getChatbotInWorkspace(input.chatbotId, input.workspaceId);

  const topK = Math.min(Math.max(input.limit ?? 5, 1), 20);
  const queryTokens = estimateTokens(input.query);
  await assertWorkspaceTokenQuota(input.workspaceId, queryTokens);
  const queryVector = await embedSingleText(input.query, 'RETRIEVAL_QUERY');
  if (queryTokens > 0) {
    await db.insert(usageLogs).values({
      workspaceId: input.workspaceId,
      chatbotId: input.chatbotId,
      model: EMBEDDING_MODEL,
      tokensUsed: queryTokens,
    });
  }
  const vectorLiteral = `[${queryVector.join(',')}]`;

  const distanceExpr = sql<number>`(${documentChunks.embedding}::vector <=> ${vectorLiteral}::vector)`;

  const rows = await db
    .select({
      chunkId: documentChunks.id,
      documentId: documentChunks.documentId,
      filename: documents.name,
      chunkIndex: documentChunks.chunkIndex,
      content: documentChunks.content,
      distance: distanceExpr,
    })
    .from(documentChunks)
    .innerJoin(documents, eq(documentChunks.documentId, documents.id))
    .where(
      and(
        eq(documentChunks.chatbotId, input.chatbotId),
        sql`${documentChunks.embedding} IS NOT NULL`
      )
    )
    .orderBy(distanceExpr)
    .limit(topK);

  return rows.map((r) => {
    const distance = Number(r.distance ?? 1);
    return {
      ...r,
      distance,
      similarity: Number(Math.max(0, 1 - distance).toFixed(4)),
    };
  });
}

export async function getChatbotByIdActive(chatbotId: string) {
  const [bot] = await db
    .select()
    .from(chatbots)
    .where(eq(chatbots.id, chatbotId))
    .limit(1);
  return bot ?? null;
}