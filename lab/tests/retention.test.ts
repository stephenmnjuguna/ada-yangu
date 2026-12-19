import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { pool } from './helpers';
import { seedBasicOrg, insertPayment, insertLedgerDeposit } from './org-helpers';
import { app } from '../../src/http/app';
import { createSession } from '../../src/auth/session';
import { SESSION_COOKIE } from '../../src/auth/middleware';
import { createFeeStructure } from '../../src/billing/feeStructure';
import { createFeeBill } from '../../src/billing/feeBill';
import { confirmPayment } from '../../src/ledger/confirm';
import { computeRetention } from '../../src/retention/compute';

const DAY_MS = 24 * 60 * 60 * 1000;

async function truncateAll() {
  await pool.query(`TRUNCATE sms_outbox, statement_tokens, payment_allocations,
    ledger_entries, incoming_payments, provider_events, fee_adjustments, fee_bills,
    fee_structures, student_guardians, guardians, students, sessions, users,
    grade_levels, academic_terms, schools RESTART IDENTITY CASCADE`);
}

async function authFor(userId: string): Promise<string> {
  const s = await createSession(userId);
  return `${SESSION_COOKIE}=${s.token}`;
}

describe('computeRetention', () => {
  beforeEach(async () => { await truncateAll(); });

  it('empty school: all counts zero, no items', async () => {
    const { schoolId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE school_id = $1', [schoolId]);
    const r = await computeRetention(schoolId);
    expect(r.items).toEqual([]);
    expect(r.counts).toEqual({ paid: 0, onTrack: 0, atRisk: 0, silent: 0, noActivity: 0 });
  });

  it('student with bill, no payments → NO_ACTIVITY', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const r = await computeRetention(schoolId);
    expect(r.items.length).toBe(1);
    expect(r.items[0].status).toBe('NO_ACTIVITY');
    expect(r.items[0].balanceMinor).toBe('2000');
    expect(r.counts.noActivity).toBe(1);
  });

  it('student whose balance is fully paid → PAID', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'RET-PAID', amountMinor: 2000,
    });
    await confirmPayment({ paymentId, actorId: userId, allocations: [{ studentId: studentAId, amountMinor: 2000 }] });

    const r = await computeRetention(schoolId);
    expect(r.items[0].status).toBe('PAID');
    expect(r.items[0].balanceMinor).toBe('0');
    expect(r.counts.paid).toBe(1);
  });

  it('active payer with recent deposit → ON_TRACK or AT_RISK (not SILENT/NO_ACTIVITY)', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    await insertLedgerDeposit({ schoolId, studentId: studentAId, amountMinor: 200 });

    const r = await computeRetention(schoolId);
    expect(['ON_TRACK', 'AT_RISK']).toContain(r.items[0].status);
    expect(r.items[0].depositCount).toBe(1);
  });

  it('deposit older than 7 days → SILENT (simulate with future nowMs)', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    await insertLedgerDeposit({ schoolId, studentId: studentAId, amountMinor: 500 });

    const future = Date.now() + 15 * DAY_MS;
    const r = await computeRetention(schoolId, future);
    expect(r.items[0].status).toBe('SILENT');
    expect(r.items[0].daysSinceLastDeposit).toBeGreaterThan(7);
    expect(r.counts.silent).toBe(1);
  });

  it('items are sorted: NO_ACTIVITY before PAID', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    await createFeeBill({ studentId: studentBId, termId, actorId: userId });

    const { paymentId } = await insertPayment({ schoolId, externalRef: 'SORT-PAID', amountMinor: 2000 });
    await confirmPayment({ paymentId, actorId: userId, allocations: [{ studentId: studentAId, amountMinor: 2000 }] });

    const r = await computeRetention(schoolId);
    expect(r.items[0].status).toBe('NO_ACTIVITY');
    expect(r.items[r.items.length - 1].status).toBe('PAID');
  });
});

describe('GET /api/retention HTTP', () => {
  beforeEach(async () => { await truncateAll(); });

  it('401 without cookie', async () => {
    const { schoolId } = await seedBasicOrg();
    const res = await request(app).get(`/api/retention?schoolId=${schoolId}`);
    expect(res.status).toBe(401);
  });

  it('403 for another school', async () => {
    const orgA = await seedBasicOrg();
    const s2 = await pool.query(
      `INSERT INTO schools (name, paybill_shortcode) VALUES ('Other', '999999') RETURNING school_id`
    );
    const b2 = await pool.query(
      `INSERT INTO users (school_id, role, name, phone)
       VALUES ($1, 'BURSAR', 'B2', '254700000777') RETURNING user_id`,
      [s2.rows[0].school_id]
    );
    const cookie = await authFor(String(b2.rows[0].user_id));
    const res = await request(app).get(`/api/retention?schoolId=${orgA.schoolId}`).set('Cookie', cookie);
    expect(res.status).toBe(403);
  });

  it('200 with items, counts and term', async () => {
    const { schoolId, userId } = await seedBasicOrg();
    const cookie = await authFor(userId);
    const res = await request(app).get(`/api/retention?schoolId=${schoolId}`).set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBe(2); // seedBasicOrg creates two students
    expect(res.body.counts).toHaveProperty('noActivity');
    expect(res.body.term).not.toBeNull();
  });
});