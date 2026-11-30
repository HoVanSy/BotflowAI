import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { users, workspaceMembers, workspaces } from '../../db/schema.js';

function createUniqueSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${base || 'ws'}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function listUserWorkspaces(userId: string) {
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

export async function createWorkspace(userId: string, input: { name: string }) {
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

function createHttpError(message: string, statusCode: number) {
  const err = new Error(message) as Error & { statusCode?: number };
  err.statusCode = statusCode;
  return err;
}

export async function updateWorkspaceName(workspaceId: string, name: string) {
  const [updated] = await db
    .update(workspaces)
    .set({ name: name.trim(), updatedAt: new Date() })
    .where(eq(workspaces.id, workspaceId))
    .returning();

  if (!updated) throw createHttpError('Workspace không tồn tại', 404);
  return updated;
}

export async function listWorkspaceMembers(workspaceId: string) {
  return db
    .select({
      userId: workspaceMembers.userId,
      role: workspaceMembers.role,
      joinedAt: workspaceMembers.joinedAt,
      email: users.email,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(workspaceMembers.userId, users.id))
    .where(eq(workspaceMembers.workspaceId, workspaceId));
}

export async function inviteWorkspaceMember(
  workspaceId: string,
  email: string,
  role: 'admin' | 'editor' | 'member'
) {
  const normalizedEmail = email.trim().toLowerCase();
  const [targetUser] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!targetUser) {
    throw createHttpError(
      'Không tìm thấy tài khoản với email này. Người được mời cần đăng ký tài khoản trước.',
      404
    );
  }

  const [existing] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, targetUser.id)
      )
    )
    .limit(1);

  if (existing) {
    throw createHttpError('Người dùng này đã là thành viên của Workspace', 409);
  }

  await db.insert(workspaceMembers).values({
    workspaceId,
    userId: targetUser.id,
    role,
  });

  return {
    userId: targetUser.id,
    email: targetUser.email,
    fullName: targetUser.fullName,
    avatarUrl: targetUser.avatarUrl,
    role,
    joinedAt: new Date(),
  };
}

export async function updateWorkspaceMemberRole(
  workspaceId: string,
  targetUserId: string,
  role: 'admin' | 'editor' | 'member'
) {
  const [member] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, targetUserId)
      )
    )
    .limit(1);

  if (!member) throw createHttpError('Thành viên không tồn tại', 404);
  if (member.role === 'owner') {
    throw createHttpError('Không thể thay đổi quyền của chủ sở hữu (Owner)', 400);
  }

  await db
    .update(workspaceMembers)
    .set({ role })
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, targetUserId)
      )
    );

  return { userId: targetUserId, role };
}

export async function removeWorkspaceMember(
  workspaceId: string,
  targetUserId: string
) {
  const [member] = await db
    .select()
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, targetUserId)
      )
    )
    .limit(1);

  if (!member) throw createHttpError('Thành viên không tồn tại', 404);
  if (member.role === 'owner') {
    throw createHttpError('Không thể xóa chủ sở hữu (Owner) khỏi Workspace', 400);
  }

  await db
    .delete(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, targetUserId)
      )
    );
}

export async function deleteWorkspace(workspaceId: string, userId: string) {
  const userWorkspaces = await db
    .select({ workspaceId: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, userId));

  if (userWorkspaces.length <= 1) {
    throw createHttpError(
      'Không thể xóa Workspace duy nhất của tài khoản. Hãy tạo Workspace khác trước khi xóa.',
      400
    );
  }

  const [deleted] = await db
    .delete(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .returning();

  if (!deleted) {
    throw createHttpError('Workspace không tồn tại', 404);
  }

  return deleted;
}