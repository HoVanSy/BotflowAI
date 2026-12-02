import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.js';
import { chatbots, workspaces } from '../../db/schema.js';
import { getPlanConfig, SUBSCRIPTION_PLANS, type PlanDefinition } from './plans.config.js';

export function listAvailablePlans() {
  return Object.values(SUBSCRIPTION_PLANS);
}

export async function assertChatbotCreationQuota(workspaceId: string) {
  const [ws] = await db
    .select({ plan: workspaces.plan })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);

  if (!ws) {
    const err = new Error('Workspace không tồn tại') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  const planCfg = getPlanConfig(ws.plan);

  const [countRow] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(chatbots)
    .where(eq(chatbots.workspaceId, workspaceId));

  const currentCount = Number(countRow?.total ?? 0);
  if (currentCount >= planCfg.maxChatbots) {
    const err = new Error(
      `Gói ${planCfg.name} chỉ cho phép tối đa ${planCfg.maxChatbots} trợ lý AI. Vui lòng nâng cấp gói để tạo thêm.`
    ) as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }
}

export async function changeWorkspacePlan(
  workspaceId: string,
  targetPlanId: PlanDefinition['id']
) {
  const planCfg = SUBSCRIPTION_PLANS[targetPlanId];
  if (!planCfg) {
    const err = new Error('Gói dịch vụ không hợp lệ') as Error & { statusCode?: number };
    err.statusCode = 400;
    throw err;
  }

  const [updated] = await db
    .update(workspaces)
    .set({
      plan: planCfg.id,
      monthlyTokenLimit: planCfg.monthlyTokenLimit,
      updatedAt: new Date(),
    })
    .where(eq(workspaces.id, workspaceId))
    .returning();

  if (!updated) {
    const err = new Error('Workspace không tồn tại') as Error & { statusCode?: number };
    err.statusCode = 404;
    throw err;
  }

  return {
    workspace: updated,
    plan: planCfg,
  };
}