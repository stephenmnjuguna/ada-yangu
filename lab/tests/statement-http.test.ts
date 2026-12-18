import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { app } from '../../src/http/app';
import { createSession } from '../../src/auth/session';
import { SESSION_COOKIE } from '../../src/auth/middleware';
import { createStatementToken } from '../../src/statement/token';

async function truncateAll() {
  await pool.query(`TRUNCATE statement_tokens, payment_allocations, ledger_entries,
    incoming_payments, provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, sessions, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

async function authFor(userId: string): Promise<string> {
  const s = await createSession(userId);
  return `${SESSION_COOKIE}=${s.token}`;
}

describe('statements HTTP', () => {
  beforeEach(async () => { await truncateAll(); });

  it('POST /api/students/:id/statement-link requires auth', async () => {
    const { studentAId } = await seedBasicOrg();
    const res = await request(app).post(`/api/students/${studentAId}/statement-link`).send({});
    expect(res.status).toBe(401);
  });

  it('POST /api/students/:id/statement-link creates token + path', async () => {
    const { studentAId, userId } = await seedBasicOrg();
    const cookie = await authFor(userId);
    const res = await request(app)
      .post(`/api/students/${studentAId}/statement-link`)
      .set('Cookie', cookie)
      .send({ ttlDays: 7 });
    expect(res.status).toBe(200);
    expect(res.body.token).toMatch(/^[0-9a-f]{64}$/);
    expect(res.body.path).toBe(`/statement/${res.body.token}`);
  });

  it('POST statement-link is 403 for another school student', async () => {
    const orgA = await seedBasicOrg();
    const s2 = await pool.query(
      `INSERT INTO schools (name, paybill_shortcode) VALUES ('Other', '999999') RETURNING school_id`
    );
    const b2 = await pool.query(
      `INSERT INTO users (school_id, role, name, phone) VALUES ($1, 'BURSAR', 'B2', '254700000777') RETURNING user_id`,
      [s2.rows[0].school_id]
    );
    const cookie = await authFor(String(b2.rows[0].user_id));
    const res = await request(app)
      .post(`/api/students/${orgA.studentAId}/statement-link`)
      .set('Cookie', cookie)
      .send({});
    expect(res.status).toBe(403);
  });

  it('GET /api/statements/:token returns statement without auth', async () => {
    const { studentAId } = await seedBasicOrg();
    const created = await createStatementToken({ studentId: studentAId });
    const res = await request(app).get(`/api/statements/${created.token}`);
    expect(res.status).toBe(200);
    expect(res.body.student.admissionNo).toBe('ADM001');
    expect(res.body.balanceMinor).toBe('0');
    expect(Array.isArray(res.body.entries)).toBe(true);
  });

  it('GET /api/statements/:token 404 for bad token', async () => {
    const res = await request(app).get(`/api/statements/${'a'.repeat(64)}`);
    expect(res.status).toBe(404);
  });

  it('GET /api/statements/:token 404 for expired token', async () => {
    const { studentAId } = await seedBasicOrg();
    const created = await createStatementToken({ studentId: studentAId });
    await pool.query(
      `UPDATE statement_tokens SET expires_at = now() - interval '1 hour' WHERE token_id = $1`,
      [created.tokenId]
    );
    const res = await request(app).get(`/api/statements/${created.token}`);
    expect(res.status).toBe(404);
  });
});