import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { createFeeStructure } from '../../src/billing/feeStructure';
import { createFeeBill } from '../../src/billing/feeBill';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('fee structures and fee bills', () => {
  beforeEach(async () => { await truncateAll(); });

  it('happy path: create fee_structure for KES 2000, then fee_bill gets frozen amount', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();

    const fs = await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId,
    });
    expect(fs.amountMinor).toBe(2000);
    expect(fs.version).toBe(1);

    const bill = await createFeeBill({
      studentId: studentAId, termId, actorId: userId,
    });
    expect(bill.amountMinor).toBe(2000);
    expect(bill.studentId).toBe(String(studentAId));
  });

  it('duplicate fee_structure for same school/term/grade/version rejected', async () => {
    const { schoolId, termId, gradeId, userId } = await seedBasicOrg();
    await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId,
    });

    await expect(
      createFeeStructure({
        schoolId, termId, gradeLevelId: gradeId, amountMinor: 2500, actorId: userId,
      })
    ).rejects.toThrow(/duplicate key/);
  });

  it('changing fee_structure after bill creation does not change existing bill', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();

    await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId,
    });
    const bill = await createFeeBill({
      studentId: studentAId, termId, actorId: userId,
    });
    expect(bill.amountMinor).toBe(2000);

    // School creates version 2 with new amount
    await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 3000, actorId: userId, version: 2,
    });

    // Original bill is FROZEN at 2000
    const check = await pool.query(
      'SELECT amount_minor FROM fee_bills WHERE fee_bill_id = $1',
      [bill.feeBillId]
    );
    expect(Number(check.rows[0].amount_minor)).toBe(2000);
  });

  it('new bill after fee_structure change picks up the new version amount', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();

    await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId,
    });
    const billA = await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    expect(billA.amountMinor).toBe(2000);

    // Version 2 with new amount
    await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 2500, actorId: userId, version: 2,
    });

    // New bill for student B uses version 2 (highest)
    const billB = await createFeeBill({ studentId: studentBId, termId, actorId: userId });
    expect(billB.amountMinor).toBe(2500);

    // Student A's bill still 2000
    expect(billA.amountMinor).toBe(2000);
  });

  it('createFeeBill fails when no fee_structure exists for the grade', async () => {
    const { termId, studentAId, userId } = await seedBasicOrg();

    await expect(
      createFeeBill({ studentId: studentAId, termId, actorId: userId })
    ).rejects.toThrow(/no fee_structure/);
  });

  it('student cannot have two fee_bills in same term', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId,
    });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    await expect(
      createFeeBill({ studentId: studentAId, termId, actorId: userId })
    ).rejects.toThrow(/duplicate key/);
  });

  it('two students in same grade each get their own bill with same amount', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await createFeeStructure({
      schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId,
    });

    const billA = await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    const billB = await createFeeBill({ studentId: studentBId, termId, actorId: userId });

    expect(billA.amountMinor).toBe(2000);
    expect(billB.amountMinor).toBe(2000);
    expect(billA.feeBillId).not.toBe(billB.feeBillId);
  });
});