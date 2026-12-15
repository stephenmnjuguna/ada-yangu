import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg, insertPayment } from './org-helpers';
import { createFeeStructure } from '../../src/billing/feeStructure';
import { createFeeBill } from '../../src/billing/feeBill';
import { confirmPayment } from '../../src/ledger/confirm';
import { reverseEntry } from '../../src/ledger/reverse';
import { computeStudentBalance } from '../../src/ledger/balance';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('computeStudentBalance', () => {
  beforeEach(async () => { await truncateAll(); });

  it('no bills, no payments: obligation 0, paid 0, balance 0', async () => {
    const { studentAId } = await seedBasicOrg();
    const bal = await computeStudentBalance(studentAId);
    expect(bal.obligationMinor).toBe(0n);
    expect(bal.paidMinor).toBe(0n);
    expect(bal.balanceMinor).toBe(0n);
  });

  it('fee bill 2000, no payments: balance 2000', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const bal = await computeStudentBalance(studentAId);
    expect(bal.obligationMinor).toBe(2000n);
    expect(bal.paidMinor).toBe(0n);
    expect(bal.balanceMinor).toBe(2000n);
  });

  it('END-TO-END: parent pays 500 via M-Pesa, balance drops from 2000 to 1500', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'MPESA-END2END-1', amountMinor: 500,
      accountReference: 'ADM001',
    });

    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    const bal = await computeStudentBalance(studentAId);
    expect(bal.obligationMinor).toBe(2000n);
    expect(bal.paidMinor).toBe(500n);
    expect(bal.balanceMinor).toBe(1500n);
  });

  it('payment confirmed then reversed: balance goes back to 2000', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'MPESA-END2END-2', amountMinor: 500,
    });
    const result = await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    await reverseEntry({
      entryId: result.ledgerEntries[0].entryId,
      reason: 'wrong student',
      actorId: userId,
    });

    const bal = await computeStudentBalance(studentAId);
    expect(bal.obligationMinor).toBe(2000n);
    expect(bal.paidMinor).toBe(0n);
    expect(bal.balanceMinor).toBe(2000n);
  });

  it('parent pays in 3 micro-deposits of 500, 500, 1000: balance goes to 0', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    for (const [ref, amt] of [['M-1', 500], ['M-2', 500], ['M-3', 1000]] as const) {
      const { paymentId } = await insertPayment({
        schoolId, externalRef: ref, amountMinor: amt,
      });
      await confirmPayment({
        paymentId, actorId: userId,
        allocations: [{ studentId: studentAId, amountMinor: amt }],
      });
    }

    const bal = await computeStudentBalance(studentAId);
    expect(bal.obligationMinor).toBe(2000n);
    expect(bal.paidMinor).toBe(2000n);
    expect(bal.balanceMinor).toBe(0n);
  });

  it('overpayment: parent pays 2500 on 2000 bill -> balance -500 (credit)', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'MPESA-OVER', amountMinor: 2500,
    });
    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 2500 }],
    });

    const bal = await computeStudentBalance(studentAId);
    expect(bal.obligationMinor).toBe(2000n);
    expect(bal.paidMinor).toBe(2500n);
    expect(bal.balanceMinor).toBe(-500n);
  });

  it('fee_adjustment (waiver) reduces obligation', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    const bill = await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    await pool.query(
      `INSERT INTO fee_adjustments (fee_bill_id, amount_minor, reason, created_by)
       VALUES ($1, -500, 'bursary', $2)`,
      [bill.feeBillId, userId]
    );

    const bal = await computeStudentBalance(studentAId);
    expect(bal.obligationMinor).toBe(1500n);
    expect(bal.balanceMinor).toBe(1500n);
  });
});