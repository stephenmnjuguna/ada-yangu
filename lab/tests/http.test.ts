import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { app } from '../../src/http/app';
import { createFeeStructure } from '../../src/billing/feeStructure';
import { createFeeBill } from '../../src/billing/feeBill';
import { createSession } from '../../src/auth/session';
import { SESSION_COOKIE } from '../../src/auth/middleware';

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

describe('HTTP API', () => {
  beforeEach(async () => { await truncateAll(); });

  it('GET /health returns ok (public)', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('POST /api/webhooks/mpesa ingests a payment (public — signature verification deferred)', async () => {
    const { schoolId } = await seedBasicOrg();
    const res = await request(app)
      .post('/api/webhooks/mpesa')
      .send({
        schoolId,
        externalEventId: 'HTTP-EVT-1',
        businessShortCode: '123456',
        externalRef: 'HTTP-REF-1',
        amountMinor: 500,
        payerPhone: '254700000111',
        accountReference: 'ADM001',
        rawPayload: { TransID: 'HTTP-REF-1' },
      });
    expect(res.status).toBe(200);
    expect(res.body.paymentId).toBeTruthy();
    expect(res.body.wasDuplicate).toBe(false);
  });

  it('POST /api/webhooks/mpesa duplicate returns wasDuplicate: true', async () => {
    const { schoolId } = await seedBasicOrg();
    const payload = {
      schoolId,
      externalEventId: 'HTTP-EVT-2',
      businessShortCode: '123456',
      externalRef: 'HTTP-REF-2',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: { TransID: 'HTTP-REF-2' },
    };
    const first = await request(app).post('/api/webhooks/mpesa').send(payload);
    const second = await request(app).post('/api/webhooks/mpesa').send(payload);
    expect(first.body.wasDuplicate).toBe(false);
    expect(second.body.wasDuplicate).toBe(true);
    expect(second.body.paymentId).toBe(first.body.paymentId);
  });

  it('GET /api/queue with auth returns classification', async () => {
    const { schoolId, userId } = await seedBasicOrg();
    await request(app).post('/api/webhooks/mpesa').send({
      schoolId,
      externalEventId: 'HTTP-Q-1',
      businessShortCode: '123456',
      externalRef: 'HTTP-Q-REF-1',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: { TransID: 'HTTP-Q-REF-1' },
    });
    const cookie = await authFor(userId);
    const res = await request(app).get(`/api/queue?schoolId=${schoolId}`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.counts.green).toBe(1);
  });

  it('GET /api/queue without schoolId returns 400 (with valid auth)', async () => {
    const { userId } = await seedBasicOrg();
    const cookie = await authFor(userId);
    const res = await request(app).get('/api/queue').set('Cookie', cookie);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/schoolId/);
  });

  it('POST /api/payments/:id/confirm confirms and updates balance', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const ingested = await request(app).post('/api/webhooks/mpesa').send({
      schoolId,
      externalEventId: 'HTTP-C-1',
      businessShortCode: '123456',
      externalRef: 'HTTP-C-REF-1',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: { TransID: 'HTTP-C-REF-1' },
    });

    const cookie = await authFor(userId);
    const confirm = await request(app)
      .post(`/api/payments/${ingested.body.paymentId}/confirm`)
      .set('Cookie', cookie)
      .send({ actorId: userId, allocations: [{ studentId: studentAId, amountMinor: 500 }] });
    expect(confirm.status).toBe(200);

    const bal = await request(app)
      .get(`/api/students/${studentAId}/balance`)
      .set('Cookie', cookie);
    expect(bal.status).toBe(200);
    expect(bal.body.balanceMinor).toBe('1500');
  });

  it('GET /api/students/:id/balance with auth returns strings', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    const cookie = await authFor(userId);
    const res = await request(app)
      .get(`/api/students/${studentAId}/balance`)
      .set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.obligationMinor).toBe('2000');
    expect(res.body.paidMinor).toBe('0');
    expect(res.body.balanceMinor).toBe('2000');
  });
});