import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { app } from '../../src/http/app';
import { createUser } from '../../src/auth/user';
import { createSession } from '../../src/auth/session';
import { SESSION_COOKIE } from '../../src/auth/middleware';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, sessions, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('auth HTTP', () => {
  beforeEach(async () => { await truncateAll(); });

  it('POST /api/auth/login valid creds → 200 + sets cookie', async () => {
    const { schoolId } = await seedBasicOrg();
    await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ schoolId, phone: '254700000555', password: 'pass12345' });
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.user.role).toBe('BURSAR');
    const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookie).toBeTruthy();
    expect(setCookie![0]).toMatch(new RegExp(`${SESSION_COOKIE}=[0-9a-f]{64}`));
  });

  it('POST /api/auth/login wrong password → 401', async () => {
    const { schoolId } = await seedBasicOrg();
    await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const res = await request(app)
      .post('/api/auth/login')
      .send({ schoolId, phone: '254700000555', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  it('POST /api/auth/login missing fields → 400', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
  });

  it('POST /api/auth/logout revokes session', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    const res = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', `${SESSION_COOKIE}=${s.token}`);
    expect(res.status).toBe(200);
    const r = await pool.query(
      'SELECT revoked_at FROM sessions WHERE session_id = $1', [s.sessionId]
    );
    expect(r.rows[0].revoked_at).not.toBeNull();
  });

  it('GET /api/auth/me with valid cookie → returns user', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555', password: 'pass12345',
    });
    const s = await createSession(user.userId);
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE}=${s.token}`);
    expect(res.status).toBe(200);
    expect(res.body.user.userId).toBe(user.userId);
    expect(res.body.user.role).toBe('BURSAR');
  });

  it('GET /api/auth/me without cookie → 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('GET /api/queue without cookie → 401', async () => {
    const { schoolId } = await seedBasicOrg();
    const res = await request(app).get(`/api/queue?schoolId=${schoolId}`);
    expect(res.status).toBe(401);
  });
});