import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { aiModels, chatbots } from '../../db/schema.js';

export const DEFAULT_MODEL_ID = 'gemini-4-hydrogen';
const LEGACY_MODEL_ID = 'gemini-2.5-flash';

export function normalizeModelId(modelId: string | null | undefined): string {
  if (!modelId || modelId === LEGACY_MODEL_ID) {
    return DEFAULT_MODEL_ID;
  }
  return modelId;
}

export async function listActiveModels() {
  return db
    .select({ id: aiModels.id, displayName: aiModels.displayName })
    .from(aiModels)
    .where(eq(aiModels.isActive, true))
    .orderBy(asc(aiModels.displayName));
}

export async function seedDefaultModel() {
  await db
    .insert(aiModels)
    .values({
      id: DEFAULT_MODEL_ID,
      displayName: DEFAULT_MODEL_ID,
      isActive: true,
    })
    .onConflictDoUpdate({
      target: aiModels.id,
      set: { displayName: DEFAULT_MODEL_ID, isActive: true },
    });

  await db
    .update(chatbots)
    .set({ modelName: DEFAULT_MODEL_ID, updatedAt: new Date() })
    .where(eq(chatbots.modelName, LEGACY_MODEL_ID));

  await db
    .update(aiModels)
    .set({ isActive: false })
    .where(eq(aiModels.id, LEGACY_MODEL_ID));
}
