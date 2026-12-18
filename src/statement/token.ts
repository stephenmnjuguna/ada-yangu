import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../db/pool';

const DEFAULT_TTL_DAYS = 30;

export interface CreatedStatementToken {
  tokenId: string;
  token: string;
  studentId: string;
  expiresAt: Date;
}

export interface ValidatedStatementToken {
  tokenId: string;
  studentId: string;
  schoolId: string;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function createStatementToken(opts: {
  studentId: number | string;
  createdBy?: number | string | null;
  ttlDays?: number;
}): Promise<CreatedStatementToken> {
  const ttlDays = opts.ttlDays ?? DEFAULT_TTL_DAYS;
  if (!Number.isInteger(ttlDays) || ttlDays <= 0) {
    throw new Error('createStatementToken: ttlDays must be a positive integer');
  }

  const s = await pool.query(
    'SELECT school_id FROM students WHERE student_id = $1',
    [opts.studentId]
  );
  if (s.rows.length === 0) {
    throw new Error(`createStatementToken: student ${opts.studentId} not found`);
  }
  const schoolId = s.rows[0].school_id;

  const token = randomBytes(32).toString('hex'); // 64 hex chars = 256 bits
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  const r = await pool.query(
    `INSERT INTO statement_tokens
       (student_id, school_id, token_hash, created_by, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING token_id, expires_at`,
    [opts.studentId, schoolId, tokenHash, opts.createdBy ?? null, expiresAt]
  );

  return {
    tokenId: String(r.rows[0].token_id),
    token,
    studentId: String(opts.studentId),
    expiresAt: new Date(r.rows[0].expires_at),
  };
}

export async function validateStatementToken(
  token: string | undefined | null
): Promise<ValidatedStatementToken | null> {
  if (!token || typeof token !== 'string') return null;
  if (!/^[0-9a-f]{64}$/.test(token)) return null;

  const tokenHash = hashToken(token);
  const r = await pool.query(
    `SELECT token_id, student_id, school_id, expires_at, revoked_at
     FROM statement_tokens WHERE token_hash = $1`,
    [tokenHash]
  );
  if (r.rows.length === 0) return null;

  const row = r.rows[0];
  if (row.revoked_at !== null) return null;
  if (new Date(row.expires_at) <= new Date()) return null;

  // Best-effort access tracking — never fails the request.
  await pool
    .query(
      `UPDATE statement_tokens
       SET last_accessed_at = now(), access_count = access_count + 1
       WHERE token_id = $1`,
      [row.token_id]
    )
    .catch(() => undefined);

  return {
    tokenId: String(row.token_id),
    studentId: String(row.student_id),
    schoolId: String(row.school_id),
  };
}

export async function revokeStatementToken(token: string): Promise<boolean> {
  if (!/^[0-9a-f]{64}$/.test(token)) return false;
  const r = await pool.query(
    `UPDATE statement_tokens SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL
     RETURNING token_id`,
    [hashToken(token)]
  );
  return r.rows.length > 0;
}