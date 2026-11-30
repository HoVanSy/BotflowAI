import fp from 'fastify-plugin';
import jwt from '@fastify/jwt';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { db } from '../db/index.js';
import { workspaceMembers } from '../db/schema.js';

export interface AuthUserPayload {
  sub: string;
  email: string;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthUserPayload;
    user: AuthUserPayload;
  }
}

declare module 'fastify' {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
    requireWorkspaceRole: (
      workspaceId: string,
      userId: string,
      allowedRoles?: Array<'owner' | 'admin' | 'editor' | 'member'>
    ) => Promise<{ role: string }>;
  }
}

export default fp(async function authPlugin(fastify: FastifyInstance) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('Missing JWT_SECRET in environment variables');
  }

  // Tokens must expire; without this option @fastify/jwt issues non-expiring tokens.
  const expiresIn = process.env.JWT_EXPIRES_IN ?? '7d';

  await fastify.register(jwt, { secret, sign: { expiresIn } });

  fastify.decorate('authenticate', async function authenticate(
    request: FastifyRequest,
    reply: FastifyReply
  ) {
    try {
      await request.jwtVerify();
    } catch {
      return reply.code(401).send({ error: 'Unauthorized', message: 'Invalid or expired token' });
    }
  });

  fastify.decorate(
    'requireWorkspaceRole',
    async function requireWorkspaceRole(
      workspaceId: string,
      userId: string,
      allowedRoles: Array<'owner' | 'admin' | 'editor' | 'member'> = [
        'owner',
        'admin',
        'editor',
        'member',
      ]
    ) {
      const [member] = await db
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspaceId),
            eq(workspaceMembers.userId, userId)
          )
        )
        .limit(1);

      if (!member) {
        const err = new Error('Forbidden: You are not a member of this workspace') as Error & {
          statusCode?: number;
        };
        err.statusCode = 403;
        throw err;
      }

      if (!allowedRoles.includes(member.role as 'owner' | 'admin' | 'editor' | 'member')) {
        const err = new Error('Bạn không có quyền thực hiện chức năng quản lý Workspace') as Error & {
          statusCode?: number;
        };
        err.statusCode = 403;
        throw err;
      }

      return member;
    }
  );
});
