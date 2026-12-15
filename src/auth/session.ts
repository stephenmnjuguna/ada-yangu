import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../db/pool';
import type { UserRole } from './user';

const DEFAULT_TTL_HOURS = 24;

export interface CreatedSession {
  sessionId: string;
  token: string;
  expiresAt: Date;
}

export interface ValidatedSession {
  sessionId: string;
  userId: string;
  schoolId: string;
  role: UserRole;
  name: string;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createSession(
  userId: number | string,
  ttlHours: number = DEFAULT_TTL_HOURS
): Promise<CreatedSession> {
  const token = randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);
  const r = await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3) RETURNING session_id, expires_at`,
    [userId, tokenHash, expiresAt]
  );
  return {
    sessionId: String(r.rows[0].session_id),
    token,
    expiresAt: new Date(r.rows[0].expires_at),
  };
}

export async function validateSession(
  token: string | undefined | null
): Promise<ValidatedSession | null> {
  if (!token || typeof token !== 'string') return null;
  const tokenHash = hashToken(token);
  const r = await pool.query(
    `SELECT s.session_id, s.expires_at, s.revoked_at,
            u.user_id, u.school_id, u.role, u.name, u.is_active
     FROM sessions s JOIN users u ON u.user_id = s.user_id
     WHERE s.token_hash = $1`,
    [tokenHash]
  );
  if (r.rows.length === 0) return null;
  const row = r.rows[0];
  if (row.revoked_at !== null) return null;
  if (new Date(row.expires_at) <= new Date()) return null;
  if (row.is_active !== true) return null;
  return {
    sessionId: String(row.session_id),
    userId: String(row.user_id),
    schoolId: String(row.school_id),
    role: row.role as UserRole,
    name: row.name,
  };
}

export async function revokeSession(token: string | undefined | null): Promise<boolean> {
  if (!token || typeof token !== 'string') return false;
  const tokenHash = hashToken(token);
  const r = await pool.query(
    `UPDATE sessions SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL RETURNING session_id`,
    [tokenHash]
  );
  return r.rows.length > 0;
}