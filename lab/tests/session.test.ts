import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { createUser } from '../../src/auth/user';
import { createSession, validateSession, revokeSession } from '../../src/auth/session';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, sessions, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('sessions', () => {
  beforeEach(async () => { await truncateAll(); });

  it('createSession + validateSession round-trip', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    expect(s.token).toMatch(/^[0-9a-f]{64}$/);
    const v = await validateSession(s.token);
    expect(v).not.toBeNull();
    expect(v!.userId).toBe(user.userId);
    expect(v!.role).toBe('BURSAR');
    expect(v!.schoolId).toBe(String(schoolId));
  });

  it('createSession stores hash, not raw token', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    const r = await pool.query('SELECT token_hash FROM sessions WHERE session_id = $1', [s.sessionId]);
    expect(r.rows[0].token_hash).not.toBe(s.token);
    expect(r.rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('validateSession returns null for unknown token', async () => {
    expect(await validateSession('not-a-real-token')).toBeNull();
  });

  it('validateSession returns null for expired session', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    await pool.query(
      `UPDATE sessions SET expires_at = now() - interval '1 hour' WHERE session_id = $1`,
      [s.sessionId]
    );
    expect(await validateSession(s.token)).toBeNull();
  });

  it('validateSession returns null for revoked session', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    await revokeSession(s.token);
    expect(await validateSession(s.token)).toBeNull();
  });

  it('validateSession returns null for inactive user', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    await pool.query('UPDATE users SET is_active = false WHERE user_id = $1', [user.userId]);
    expect(await validateSession(s.token)).toBeNull();
  });

  it('revokeSession on bogus token returns false', async () => {
    expect(await revokeSession('not-a-real-token')).toBe(false);
  });

  it('revokeSession on valid token returns true and marks revoked', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    expect(await revokeSession(s.token)).toBe(true);
    const r = await pool.query(
      'SELECT revoked_at FROM sessions WHERE session_id = $1', [s.sessionId]
    );
    expect(r.rows[0].revoked_at).not.toBeNull();
  });
});