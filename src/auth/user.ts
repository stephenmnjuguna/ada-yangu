import { pool } from '../db/pool';
import { hashPassword, verifyPassword } from './password';

export type UserRole = 'BURSAR' | 'SUPERVISOR' | 'ADMIN';

export interface CreateUserInput {
  schoolId: number | string;
  role: UserRole;
  name: string;
  phone: string;
  password: string;
  email?: string;
}

export interface UserRow {
  userId: string;
  schoolId: string;
  role: UserRole;
  name: string;
  phone: string | null;
  email: string | null;
}

export interface AuthenticatedUser {
  userId: string;
  schoolId: string;
  role: UserRole;
  name: string;
}

export async function createUser(input: CreateUserInput): Promise<UserRow> {
  if (!input.name || input.name.trim().length === 0) {
    throw new Error('createUser: name is required');
  }
  if (!input.phone || input.phone.trim().length === 0) {
    throw new Error('createUser: phone is required');
  }
  const passwordHash = await hashPassword(input.password);

  const r = await pool.query(
    `INSERT INTO users (school_id, role, name, phone, email, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING user_id, school_id, role, name, phone, email`,
    [input.schoolId, input.role, input.name, input.phone, input.email ?? null, passwordHash]
  );
  const row = r.rows[0];
  return {
    userId: String(row.user_id),
    schoolId: String(row.school_id),
    role: row.role as UserRole,
    name: row.name,
    phone: row.phone,
    email: row.email,
  };
}

// Returns the authenticated user or null. Never throws on wrong password —
// callers should treat both "no such user" and "wrong password" identically
// to avoid user enumeration.
export async function authenticateUser(
  schoolId: number | string,
  phone: string,
  password: string
): Promise<AuthenticatedUser | null> {
  if (!phone || !password) return null;

  const r = await pool.query(
    `SELECT user_id, school_id, role, name, is_active, password_hash
     FROM users WHERE school_id = $1 AND phone = $2`,
    [schoolId, phone]
  );
  if (r.rows.length === 0) return null;

  const row = r.rows[0];
  if (row.is_active !== true) return null;
  if (!row.password_hash) return null;

  const ok = await verifyPassword(row.password_hash, password);
  if (!ok) return null;

  return {
    userId: String(row.user_id),
    schoolId: String(row.school_id),
    role: row.role as UserRole,
    name: row.name,
  };
}