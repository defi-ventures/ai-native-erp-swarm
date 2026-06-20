import { db } from "./db";
import { memberships, workspaces } from "../db/schema/core";
import { and, eq } from "drizzle-orm";
import { assertRole, WorkspaceRole } from "./rbac";

/**
 * Resolves the role of a user in a given workspace.
 * Throws an error if no membership is found.
 */
export async function getWorkspaceRole(
  workspaceId: string,
  userId: string
): Promise<WorkspaceRole> {
  const [membership] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.workspaceId, workspaceId),
        eq(memberships.userId, userId)
      )
    )
    .limit(1);

  if (!membership) {
    throw new Error(`User ${userId} is not a member of workspace ${workspaceId}`);
  }

  return membership.role as WorkspaceRole;
}

/**
 * Asserts that a user has the required role in a given workspace.
 */
export async function assertWorkspaceRole(
  workspaceId: string,
  userId: string,
  requiredRole: WorkspaceRole
): Promise<void> {
  const role = await getWorkspaceRole(workspaceId, userId);
  assertRole(role, requiredRole);
}

/**
 * RLS simulator context to run a query with RLS checks
 */
export async function verifyWorkspaceAccess(
  workspaceId: string,
  userId: string
): Promise<boolean> {
  const [membership] = await db
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.workspaceId, workspaceId),
        eq(memberships.userId, userId)
      )
    )
    .limit(1);
  return !!membership;
}
