import { db } from '../../db/index.js';
import { usageLogs } from '../../db/schema.js';
import { assertWorkspaceTokenQuota } from '../analytics/analytics.service.js';
import { estimateTokens } from './chunker.js';

export const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-001';
const EMBEDDING_DIMENSIONS = 768;

function getGeminiApiKey(): string {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!key) {
    throw new Error('Missing GEMINI_API_KEY in environment variables');
  }
  return key;
}

export async function embedSingleText(
  text: string,
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' = 'RETRIEVAL_DOCUMENT'
): Promise<number[]> {
  const apiKey = getGeminiApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: `models/${EMBEDDING_MODEL}`,
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini embedding error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    embedding?: { values?: number[] };
  };

  const values = data.embedding?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Expected ${EMBEDDING_DIMENSIONS}-dim embedding vector, received ${values?.length ?? 0}`
    );
  }

  return values;
}

export async function embedTextsBatch(
  texts: string[],
  context: { workspaceId: string; chatbotId: string; documentId?: string }
): Promise<number[][]> {
  const vectors: number[][] = [];
  const totalEstimatedTokens = texts.reduce(
    (total, text) => total + estimateTokens(text),
    0
  );
  await assertWorkspaceTokenQuota(context.workspaceId, totalEstimatedTokens);

  for (const text of texts) {
    const vec = await embedSingleText(text, 'RETRIEVAL_DOCUMENT');
    vectors.push(vec);
  }

  if (totalEstimatedTokens > 0) {
    await db.insert(usageLogs).values({
      workspaceId: context.workspaceId,
      chatbotId: context.chatbotId,
      model: EMBEDDING_MODEL,
      tokensUsed: totalEstimatedTokens,
    });
  }

  return vectors;
}