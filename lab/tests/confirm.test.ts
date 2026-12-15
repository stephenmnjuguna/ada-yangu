import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg, insertPayment, getStudentBalance } from './org-helpers';
import { confirmPayment } from '../../src/ledger/confirm';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('confirmPayment', () => {
  beforeEach(async () => { await truncateAll(); });

  it('happy path: single allocation, full payment', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'CONF-HAPPY', amountMinor: 2000,
    });

    const result = await confirmPayment({
      paymentId,
      actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 2000 }],
    });

    expect(result.allocations.length).toBe(1);
    expect(result.ledgerEntries.length).toBe(1);
    expect(await getStudentBalance(studentAId)).toBe(2000n);

    const p = await pool.query(
      'SELECT matching_status, allocation_status FROM incoming_payments WHERE payment_id = $1',
      [paymentId]
    );
    expect(p.rows[0].matching_status).toBe('MATCHED');
    expect(p.rows[0].allocation_status).toBe('FULLY_ALLOCATED');
  });

  it('partial allocation: 500 of 2000, status PARTIALLY_ALLOCATED', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'CONF-PART', amountMinor: 2000,
    });

    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    expect(await getStudentBalance(studentAId)).toBe(500n);
    const p = await pool.query(
      'SELECT allocation_status FROM incoming_payments WHERE payment_id = $1',
      [paymentId]
    );
    expect(p.rows[0].allocation_status).toBe('PARTIALLY_ALLOCATED');
  });

  it('split allocation across two siblings', async () => {
    const { schoolId, studentAId, studentBId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'CONF-SPLIT', amountMinor: 500,
    });

    const result = await confirmPayment({
      paymentId, actorId: userId,
      allocations: [
        { studentId: studentAId, amountMinor: 300 },
        { studentId: studentBId, amountMinor: 200 },
      ],
    });

    expect(result.ledgerEntries.length).toBe(2);
    expect(await getStudentBalance(studentAId)).toBe(300n);
    expect(await getStudentBalance(studentBId)).toBe(200n);
    const p = await pool.query(
      'SELECT allocation_status FROM incoming_payments WHERE payment_id = $1',
      [paymentId]
    );
    expect(p.rows[0].allocation_status).toBe('FULLY_ALLOCATED');
  });

  it('rejects over-allocation and rolls back completely', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'CONF-OVER', amountMinor: 500,
    });

    await expect(
      confirmPayment({
        paymentId, actorId: userId,
        allocations: [{ studentId: studentAId, amountMinor: 600 }],
      })
    ).rejects.toThrow(/exceed payment amount/);

    expect(await getStudentBalance(studentAId)).toBe(0n);
    const a = await pool.query(
      'SELECT COUNT(*) FROM payment_allocations WHERE payment_id = $1',
      [paymentId]
    );
    expect(Number(a.rows[0].count)).toBe(0);
    const e = await pool.query(
      'SELECT COUNT(*) FROM ledger_entries WHERE student_id = $1',
      [studentAId]
    );
    expect(Number(e.rows[0].count)).toBe(0);
  });

  it('FOR UPDATE proof: 20 concurrent confirms on same 500 payment -> exactly 5 succeed', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'CONF-RACE', amountMinor: 500,
    });

    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        confirmPayment({
          paymentId, actorId: userId,
          allocations: [{ studentId: studentAId, amountMinor: 100 }],
        })
          .then(() => 'ok')
          .catch((e: Error) => {
            const msg = e.message || '';
            if (msg.includes('exceed') || msg.includes('already fully allocated')) return 'rejected';
            return 'other';
          })
      )
    );

    expect(results.filter((r) => r === 'ok').length).toBe(5);
    expect(results.filter((r) => r === 'rejected').length).toBe(15);
    expect(results.filter((r) => r === 'other').length).toBe(0);
    expect(await getStudentBalance(studentAId)).toBe(500n);

    const e = await pool.query(
      'SELECT COUNT(*) FROM ledger_entries WHERE student_id = $1',
      [studentAId]
    );
    expect(Number(e.rows[0].count)).toBe(5);
  });

  it('concurrent confirms on different payments to same student all succeed', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const payments = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        insertPayment({ schoolId, externalRef: `CONF-DIFF-${i}`, amountMinor: 100 })
      )
    );

    const results = await Promise.all(
      payments.map((p) =>
        confirmPayment({
          paymentId: p.paymentId, actorId: userId,
          allocations: [{ studentId: studentAId, amountMinor: 100 }],
        })
          .then(() => 'ok')
          .catch((e: Error) => e.message)
      )
    );

    expect(results.filter((r) => r === 'ok').length).toBe(10);
    expect(await getStudentBalance(studentAId)).toBe(1000n);
  });
});