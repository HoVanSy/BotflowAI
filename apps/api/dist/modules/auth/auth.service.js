import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users, workspaceMembers, workspaces } from '../../db/schema.js';
function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
    const [salt, originalHex] = storedHash.split(':');
    if (!salt || !originalHex)
        return false;
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const originalBuf = Buffer.from(originalHex, 'hex');
    if (derivedBuf.length !== originalBuf.length)
        return false;
    return crypto.timingSafeEqual(derivedBuf, originalBuf);
}
function buildSlug(base) {
    const cleaned = base
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40);
    const suffix = crypto.randomBytes(3).toString('hex');
    return `${cleaned || 'workspace'}-${suffix}`;
}
export async function registerUser(input) {
    const emailNormalized = input.email.trim().toLowerCase();
    const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, emailNormalized))
        .limit(1);
    if (existing) {
        const err = new Error('Email already registered');
        err.statusCode = 409;
        throw err;
    }
    const passwordHash = hashPassword(input.password);
    return await db.transaction(async (tx) => {
        const [createdUser] = await tx
            .insert(users)
            .values({
            email: emailNormalized,
            passwordHash,
            fullName: input.fullName.trim(),
        })
            .returning({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            createdAt: users.createdAt,
        });
        const wsName = input.workspaceName?.trim() || `${input.fullName.trim()}'s Workspace`;
        const [createdWorkspace] = await tx
            .insert(workspaces)
            .values({
            name: wsName,
            slug: buildSlug(wsName),
            plan: 'free',
        })
            .returning();
        await tx.insert(workspaceMembers).values({
            workspaceId: createdWorkspace.id,
            userId: createdUser.id,
            role: 'owner',
        });
        return {
            user: createdUser,
            defaultWorkspace: createdWorkspace,
        };
    });
}
export async function loginUser(input) {
    const emailNormalized = input.email.trim().toLowerCase();
    const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, emailNormalized))
        .limit(1);
    if (!user || !verifyPassword(input.password, user.passwordHash)) {
        const err = new Error('Invalid email or password');
        err.statusCode = 401;
        throw err;
    }
    return {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
    };
}
export async function getCurrentUser(userId) {
    const [user] = await db
        .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        createdAt: users.createdAt,
    })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
    return user ?? null;
}
