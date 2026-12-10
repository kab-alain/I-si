import { query } from './postgres';
import { User, UserRole, ApprovalStatus } from '../types/user';

interface DbUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  organization?: string;
  approvalStatus?: ApprovalStatus;
  password_hash?: string;
}

function mapUser(row: DbUserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.createdAt,
    organization: row.organization ?? undefined,
    approvalStatus: (row.approvalStatus as ApprovalStatus) ?? 'approved',
  };
}

const USER_SELECT =
  'id, email, name, role, organization, approval_status as "approvalStatus", created_at as "createdAt"';

/**
 * Creates a new user in the PostgreSQL database.
 */
export async function createUser(
  email: string,
  name: string,
  role: UserRole,
  passwordHash: string,
  options?: { organization?: string; approvalStatus?: ApprovalStatus }
): Promise<User> {
  const emailLower = email.toLowerCase().trim();
  const approvalStatus =
    options?.approvalStatus ?? (role === 'analyst' ? 'pending' : 'approved');

  const res = await query(
    `INSERT INTO users (email, name, role, password_hash, organization, approval_status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${USER_SELECT}`,
    [emailLower, name, role, passwordHash, options?.organization ?? null, approvalStatus]
  );
  return mapUser(res.rows[0]);
}

/**
 * Finds a user by email and role (includes password hash for auth).
 */
export async function getUserByEmailAndRole(
  email: string,
  role: UserRole,
  includePassword = false
): Promise<(User & { passwordHash?: string }) | null> {
  const emailLower = email.toLowerCase().trim();
  const fields = includePassword
    ? `${USER_SELECT}, password_hash as "passwordHash"`
    : USER_SELECT;

  const res = await query(
    `SELECT ${fields} FROM users WHERE email = $1 AND role = $2`,
    [emailLower, role]
  );
  if (res.rows.length === 0) return null;

  const row = res.rows[0];
  const user = mapUser(row);
  if (includePassword) {
    return { ...user, passwordHash: row.passwordHash };
  }
  return user;
}

export async function getUserById(userId: string): Promise<User | null> {
  const res = await query(
    `SELECT ${USER_SELECT} FROM users WHERE id = $1`,
    [userId]
  );
  if (res.rows.length === 0) return null;
  return mapUser(res.rows[0]);
}

/**
 * Gets all registered users (for admin dashboard).
 */
export async function getAllUsers(): Promise<User[]> {
  const res = await query(
    `SELECT ${USER_SELECT} FROM users ORDER BY created_at DESC`
  );
  return res.rows.map(mapUser);
}

/**
 * Update analyst approval status (admin action).
 */
export async function updateUserApprovalStatus(
  userId: string,
  approvalStatus: ApprovalStatus
): Promise<User | null> {
  const res = await query(
    `UPDATE users SET approval_status = $1
     WHERE id = $2 AND role = 'analyst'
     RETURNING ${USER_SELECT}`,
    [approvalStatus, userId]
  );
  if (res.rows.length === 0) return null;
  return mapUser(res.rows[0]);
}

/**
 * Update non-admin user role permission (`public_user` <-> `analyst`, admin action).
 * Revokes existing sessions for that user so new permissions take effect immediately.
 */
export async function updateNonAdminUserRole(
  userId: string,
  nextRole: 'public_user' | 'analyst'
): Promise<User | null> {
  const res = await query(
    `UPDATE users
     SET role = $1,
         approval_status = 'approved'
     WHERE id = $2 AND role IN ('public_user', 'analyst')
     RETURNING ${USER_SELECT}`,
    [nextRole, userId]
  );
  if (res.rows.length === 0) return null;
  await query('DELETE FROM auth_sessions WHERE user_id = $1', [userId]);
  return mapUser(res.rows[0]);
}

export interface AdminUserUpdateInput {
  name: string;
  email: string;
  organization: string | null;
  role?: 'public_user' | 'analyst';
  approvalStatus?: ApprovalStatus;
  passwordHash?: string;
  revokeSessions?: boolean;
}

/**
 * Full admin edit of a user's details (name, email, organization, and for non-admins: role & approval status;
 * plus optional password reset). Revokes active sessions when security-sensitive fields change.
 */
export async function updateUserDetails(
  userId: string,
  input: AdminUserUpdateInput
): Promise<User | null> {
  const emailLower = input.email.toLowerCase().trim();
  const nameTrimmed = input.name.trim();
  const orgNormalized = input.organization ? input.organization.trim() || null : null;

  const setClauses: string[] = [
    'name = $1',
    'email = $2',
    'organization = $3',
  ];
  const params: unknown[] = [nameTrimmed, emailLower, orgNormalized];

  if (input.role) {
    params.push(input.role);
    setClauses.push(`role = $${params.length}`);
  }
  if (input.approvalStatus) {
    params.push(input.approvalStatus);
    setClauses.push(`approval_status = $${params.length}`);
  }
  if (input.passwordHash) {
    params.push(input.passwordHash);
    setClauses.push(`password_hash = $${params.length}`);
  }

  params.push(userId);
  const res = await query(
    `UPDATE users
     SET ${setClauses.join(', ')}
     WHERE id = $${params.length}
     RETURNING ${USER_SELECT}`,
    params
  );

  if (res.rows.length === 0) return null;

  if (input.revokeSessions) {
    await query('DELETE FROM auth_sessions WHERE user_id = $1', [userId]);
  }

  return mapUser(res.rows[0]);
}

/**
 * Deletes a non-admin user account (admin accounts are protected).
 */
export async function deleteNonAdminUser(userId: string): Promise<User | null> {
  const res = await query(
    `DELETE FROM users
     WHERE id = $1 AND role IN ('public_user', 'analyst')
     RETURNING ${USER_SELECT}`,
    [userId]
  );
  if (res.rows.length === 0) return null;
  return mapUser(res.rows[0]);
}

/**
 * Revokes all active sessions and pending login challenges for a specific user.
 */
export async function revokeUserSessions(userId: string): Promise<number> {
  const res = await query('DELETE FROM auth_sessions WHERE user_id = $1', [userId]);
  return res.rowCount ?? 0;
}
