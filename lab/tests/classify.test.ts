import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg, insertPayment } from './org-helpers';
import { confirmPayment } from '../../src/ledger/confirm';
import {
  classifyPayment,
  listQueue,
} from '../../src/review/classify';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('classifyPayment', () => {
  beforeEach(async () => { await truncateAll(); });

  it('GREEN: account_reference matches admission_no exactly', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'C-1', amountMinor: 500, accountReference: 'ADM001',
    });
    const c = await classifyPayment(paymentId);
    expect(c.classification).toBe('GREEN');
    expect(c.suggestedStudentIds).toEqual([String(studentAId)]);
  });

  it('GREEN: case-insensitive match (adm001)', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'C-2', amountMinor: 500, accountReference: 'adm001',
    });
    const c = await classifyPayment(paymentId);
    expect(c.classification).toBe('GREEN');
    expect(c.suggestedStudentIds).toEqual([String(studentAId)]);
  });

  it('GREEN: whitespace-trimmed match ("  ADM001  ")', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'C-3', amountMinor: 500, accountReference: '  ADM001  ',
    });
    const c = await classifyPayment(paymentId);
    expect(c.classification).toBe('GREEN');
    expect(c.suggestedStudentIds).toEqual([String(studentAId)]);
  });

  it('AMBER: bad reference, but payer_phone has prior allocation to student A', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();

    // First payment: allocated to student A, establishing phone history
    const first = await insertPayment({
      schoolId, externalRef: 'C-HIST-1', amountMinor: 500,
      accountReference: 'ADM001', payerPhone: '254700000111',
    });
    await confirmPayment({
      paymentId: first.paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    // Second payment: bad reference, same phone
    const second = await insertPayment({
      schoolId, externalRef: 'C-HIST-2', amountMinor: 300,
      accountReference: 'BADREF', payerPhone: '254700000111',
    });
    const c = await classifyPayment(second.paymentId);
    expect(c.classification).toBe('AMBER');
    expect(c.suggestedStudentIds).toEqual([String(studentAId)]);
  });

  it('AMBER: phone history with two students suggests both', async () => {
    const { schoolId, studentAId, studentBId, userId } = await seedBasicOrg();

    const first = await insertPayment({
      schoolId, externalRef: 'C-MULTI-1', amountMinor: 100,
      accountReference: 'ADM001', payerPhone: '254700000222',
    });
    await confirmPayment({
      paymentId: first.paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 100 }],
    });

    const second = await insertPayment({
      schoolId, externalRef: 'C-MULTI-2', amountMinor: 100,
      accountReference: 'ADM002', payerPhone: '254700000222',
    });
    await confirmPayment({
      paymentId: second.paymentId, actorId: userId,
      allocations: [{ studentId: studentBId, amountMinor: 100 }],
    });

    const third = await insertPayment({
      schoolId, externalRef: 'C-MULTI-3', amountMinor: 300,
      accountReference: 'BADREF', payerPhone: '254700000222',
    });
    const c = await classifyPayment(third.paymentId);
    expect(c.classification).toBe('AMBER');
    expect(c.suggestedStudentIds.sort()).toEqual(
      [String(studentAId), String(studentBId)].sort()
    );
  });

  it('RED: no ref match, no phone history', async () => {
    const { schoolId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'C-RED-1', amountMinor: 200,
      accountReference: 'UNKNOWN999', payerPhone: '254799999999',
    });
    const c = await classifyPayment(paymentId);
    expect(c.classification).toBe('RED');
    expect(c.suggestedStudentIds).toEqual([]);
  });

  it('RED: inactive student with no phone history falls through to RED', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    await pool.query(
      'UPDATE students SET is_active = false WHERE student_id = $1', [studentAId]
    );

    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'C-INACTIVE', amountMinor: 200,
      accountReference: 'ADM001', payerPhone: '254799999999',
    });
    const c = await classifyPayment(paymentId);
    expect(c.classification).toBe('RED');
  });

  it('listQueue: mixed GREEN/AMBER/RED with correct counts and order', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();

    // Establish phone history for AMBER later
    const hist = await insertPayment({
      schoolId, externalRef: 'C-HIST-A', amountMinor: 100,
      accountReference: 'ADM001', payerPhone: '254700000333',
    });
    await confirmPayment({
      paymentId: hist.paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 100 }],
    });

    // Three pending payments: AMBER, RED, GREEN (in this insertion order)
    const p1 = await insertPayment({
      schoolId, externalRef: 'C-Q-1', amountMinor: 200,
      accountReference: 'BADREF', payerPhone: '254700000333',
    });
    // tiny pause so received_at differs
    await new Promise((r) => setTimeout(r, 10));
    const p2 = await insertPayment({
      schoolId, externalRef: 'C-Q-2', amountMinor: 200,
      accountReference: 'UNKNOWN', payerPhone: '254799999999',
    });
    await new Promise((r) => setTimeout(r, 10));
    const p3 = await insertPayment({
      schoolId, externalRef: 'C-Q-3', amountMinor: 200,
      accountReference: 'ADM002', payerPhone: '254700000444',
    });

    const q = await listQueue(schoolId);
    expect(q.counts).toEqual({ green: 1, amber: 1, red: 1 });
    expect(q.items.map((i) => i.classification)).toEqual(['AMBER', 'RED', 'GREEN']);
    expect(q.items[0].paymentId).toBe(p1.paymentId);
    expect(q.items[1].paymentId).toBe(p2.paymentId);
    expect(q.items[2].paymentId).toBe(p3.paymentId);
  });
});