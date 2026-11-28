import { asc, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { aiModels } from '../../db/schema.js';
export const DEFAULT_MODEL_ID = 'gemini-4-hydrogen';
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
}
