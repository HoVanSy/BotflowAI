import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { workspaceMembers, workspaces } from '../../db/schema.js';
function createUniqueSlug(name) {
    const base = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
    return `${base || 'ws'}-${crypto.randomBytes(3).toString('hex')}`;
}
export async function listUserWorkspaces(userId) {
    return await db
        .select({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        plan: workspaces.plan,
        monthlyTokenLimit: workspaces.monthlyTokenLimit,
        role: workspaceMembers.role,
        createdAt: workspaces.createdAt,
    })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaceMembers.workspaceId, workspaces.id))
        .where(eq(workspaceMembers.userId, userId));
}
export async function createWorkspace(userId, input) {
    return await db.transaction(async (tx) => {
        const [ws] = await tx
            .insert(workspaces)
            .values({
            name: input.name.trim(),
            slug: createUniqueSlug(input.name),
            plan: 'free',
        })
            .returning();
        await tx.insert(workspaceMembers).values({
            workspaceId: ws.id,
            userId,
            role: 'owner',
        });
        return { ...ws, role: 'owner' };
    });
}
