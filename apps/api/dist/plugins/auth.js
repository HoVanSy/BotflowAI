import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { workspaceMembers } from '../db/schema.js';
export default fp(async function authPlugin(fastify) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        throw new Error('Missing JWT_SECRET in environment variables');
    }
    await fastify.register(jwt, { secret });
    fastify.decorate('authenticate', async function authenticate(request, reply) {
        try {
            await request.jwtVerify();
        }
        catch {
            return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid or expired token' });
        }
    });
    fastify.decorate('requireWorkspaceRole', async function requireWorkspaceRole(workspaceId, userId, allowedRoles = ['owner', 'admin', 'member']) {
        const [member] = await db
            .select({ role: workspaceMembers.role })
            .from(workspaceMembers)
            .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId)))
            .limit(1);
        if (!member) {
            const err = new Error('Forbidden: You are not a member of this workspace');
            err.statusCode = 403;
            throw err;
        }
        if (!allowedRoles.includes(member.role)) {
            const err = new Error('Forbidden: Insufficient workspace permissions');
            err.statusCode = 403;
            throw err;
        }
        return member;
    });
});
