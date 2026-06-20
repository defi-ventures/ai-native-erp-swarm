export type WorkspaceRole =
  | "OWNER"
  | "ADMIN"
  | "ACCOUNTANT"
  | "SALES"
  | "PURCHASING"
  | "INVENTORY"
  | "HR"
  | "ANALYST"
  | "VIEWER";

export type AccountRole = "OWNER" | "BILLING_ADMIN" | "MEMBER";

// Simple hierarchy index for WorkspaceRole (lower number = higher privilege)
export const ROLE_HIERARCHY: Record<WorkspaceRole, number> = {
  OWNER: 0,
  ADMIN: 1,
  ACCOUNTANT: 2,
  HR: 3,
  PURCHASING: 4,
  SALES: 4,
  INVENTORY: 4,
  ANALYST: 5,
  VIEWER: 6,
};

/**
 * Checks if the user's role meets or exceeds the required role.
 */
export function hasRequiredRole(userRole: WorkspaceRole, requiredRole: WorkspaceRole): boolean {
  const userRank = ROLE_HIERARCHY[userRole];
  const requiredRank = ROLE_HIERARCHY[requiredRole];
  return userRank <= requiredRank;
}

/**
 * Asserts that the user has the required role. Throws an error otherwise.
 */
export function assertRole(userRole: WorkspaceRole, requiredRole: WorkspaceRole) {
  if (!hasRequiredRole(userRole, requiredRole)) {
    throw new Error(`Forbidden: Required role ${requiredRole}, but user is ${userRole}`);
  }
}
