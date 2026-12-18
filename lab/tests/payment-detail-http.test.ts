import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { pool } from './helpers';
import { seedBasicOrg, insertPayment } from './org-helpers';
import { app } from '../../src/http/app';
import { createSession } from '../../src/auth/session';
import { SESSION_COOKIE } from '../../src/auth/middleware';
import { confirmPayment } from '../../src/ledger/confirm';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, sessions, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

async function authFor(userId: string): Promise<string> {
  const s = await createSession(userId);
  return `${SESSION_COOKIE}=${s.token}`;
}

describe('GET /api/payments/:paymentId', () => {
  beforeEach(async () => { await truncateAll(); });

  it('returns payment + classification for pending payment (RED)', async () => {
    const { schoolId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'PD-HTTP-1', amountMinor: 500,
      accountReference: 'ADM999', payerPhone: '254700000111',
    });
    const cookie = await authFor(userId);
    const res = await request(app).get(`/api/payments/${paymentId}`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.payment.amountMinor).toBe(500);
    expect(res.body.payment.externalRef).toBe('PD-HTTP-1');
    expect(res.body.classification.classification).toBe('RED');
    expect(res.body.classification.suggestedStudentIds).toEqual([]);
  });

  it('returns GREEN classification when admission_no matches a student', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'PD-HTTP-2', amountMinor: 500,
      accountReference: 'ADM001', payerPhone: '254700000111',
    });
    const cookie = await authFor(userId);
    const res = await request(app).get(`/api/payments/${paymentId}`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.classification.classification).toBe('GREEN');
    expect(res.body.classification.suggestedStudentIds).toEqual([String(studentAId)]);
  });

  it('returns 401 without cookie', async () => {
    const { schoolId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'PD-HTTP-3', amountMinor: 500,
    });
    const res = await request(app).get(`/api/payments/${paymentId}`);
    expect(res.status).toBe(401);
  });

  it('returns 403 for payment in a different school', async () => {
    const orgA = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId: orgA.schoolId, externalRef: 'PD-HTTP-4', amountMinor: 500,
    });

    const s2 = await pool.query(
      `INSERT INTO schools (name, paybill_shortcode) VALUES ('Other', '999999') RETURNING school_id`
    );
    const schoolId2 = s2.rows[0].school_id;
    const bursar2 = await pool.query(
      `INSERT INTO users (school_id, role, name, phone) VALUES ($1, 'BURSAR', 'B2', '254700000777') RETURNING user_id`,
      [schoolId2]
    );
    const cookie = await authFor(String(bursar2.rows[0].user_id));

    const res = await request(app).get(`/api/payments/${paymentId}`).set('Cookie', cookie);
    expect(res.status).toBe(403);
  });

  it('returns 404 for unknown payment', async () => {
    const { userId } = await seedBasicOrg();
    const cookie = await authFor(userId);
    const res = await request(app).get('/api/payments/999999').set('Cookie', cookie);
    expect(res.status).toBe(404);
  });

  it('returns payment without classification for MATCHED payment', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'PD-HTTP-5', amountMinor: 500,
      accountReference: 'ADM001',
    });
    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });
    const cookie = await authFor(userId);
    const res = await request(app).get(`/api/payments/${paymentId}`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.payment.matchingStatus).toBe('MATCHED');
    expect(res.body.classification).toBeUndefined();
  });
});