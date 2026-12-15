import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { app } from '../../src/http/app';
import { createFeeStructure } from '../../src/billing/feeStructure';
import { createFeeBill } from '../../src/billing/feeBill';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('HTTP API', () => {
  beforeEach(async () => { await truncateAll(); });

  it('GET /health returns ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.db).toBe('up');
  });

  it('POST /api/webhooks/mpesa ingests a payment and returns paymentId', async () => {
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

  it('GET /api/queue returns classification for pending payments', async () => {
    const { schoolId } = await seedBasicOrg();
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
    const res = await request(app).get(`/api/queue?schoolId=${schoolId}`);
    expect(res.status).toBe(200);
    expect(res.body.counts.green).toBe(1);
    expect(res.body.items[0].classification).toBe('GREEN');
  });

  it('GET /api/queue without schoolId returns 400', async () => {
    const res = await request(app).get('/api/queue');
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

    const confirm = await request(app)
      .post(`/api/payments/${ingested.body.paymentId}/confirm`)
      .send({
        actorId: userId,
        allocations: [{ studentId: studentAId, amountMinor: 500 }],
      });
    expect(confirm.status).toBe(200);
    expect(confirm.body.ledgerEntries.length).toBe(1);

    const bal = await request(app).get(`/api/students/${studentAId}/balance`);
    expect(bal.status).toBe(200);
    expect(bal.body.balanceMinor).toBe('1500');
  });

  it('GET /api/students/:id/balance returns obligation, paid, balance as strings', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const res = await request(app).get(`/api/students/${studentAId}/balance`);
    expect(res.status).toBe(200);
    expect(res.body.obligationMinor).toBe('2000');
    expect(res.body.paidMinor).toBe('0');
    expect(res.body.balanceMinor).toBe('2000');
  });
});