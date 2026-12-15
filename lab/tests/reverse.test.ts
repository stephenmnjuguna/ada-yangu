import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg, insertLedgerDeposit, getStudentBalance } from './org-helpers';
import { reverseEntry } from '../../src/ledger/reverse';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('reverseEntry', () => {
  beforeEach(async () => { await truncateAll(); });

  it('happy path: reverses a 2000 deposit, balance goes to 0, both rows survive', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    expect(await getStudentBalance(studentAId)).toBe(2000n);

    const rev = await reverseEntry({
      entryId: dep.entryId, reason: 'wrong student', actorId: userId,
    });

    expect(rev.amountMinor).toBe(-2000);
    expect(rev.reversesEntryId).toBe(dep.entryId);
    expect(await getStudentBalance(studentAId)).toBe(0n);

    const rows = await pool.query(
      'SELECT COUNT(*) FROM ledger_entries WHERE student_id = $1', [studentAId]
    );
    expect(Number(rows.rows[0].count)).toBe(2);
  });

  it('reason is required (empty reason throws before touching DB)', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 1000,
    });

    await expect(
      reverseEntry({ entryId: dep.entryId, reason: '', actorId: userId })
    ).rejects.toThrow(/reason is required/);
    await expect(
      reverseEntry({ entryId: dep.entryId, reason: '   ', actorId: userId })
    ).rejects.toThrow(/reason is required/);

    expect(await getStudentBalance(studentAId)).toBe(1000n);
  });

  it('reversal of a reversal rejected', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    const rev = await reverseEntry({
      entryId: dep.entryId, reason: 'first', actorId: userId,
    });

    await expect(
      reverseEntry({ entryId: rev.reversalEntryId, reason: 'try again', actorId: userId })
    ).rejects.toThrow(/cannot itself be reversed/);
  });

  it('second reversal of same original rejected (partial unique index)', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    await reverseEntry({ entryId: dep.entryId, reason: 'first', actorId: userId });

    await expect(
      reverseEntry({ entryId: dep.entryId, reason: 'second', actorId: userId })
    ).rejects.toThrow(/one_reversal_per_original|duplicate key/);
  });

  it('nonexistent entry throws, nothing inserted', async () => {
    const { userId } = await seedBasicOrg();
    await expect(
      reverseEntry({ entryId: 999999, reason: 'nope', actorId: userId })
    ).rejects.toThrow(/not found/);

    const rows = await pool.query(
      "SELECT COUNT(*) FROM ledger_entries WHERE entry_type = 'REVERSAL'"
    );
    expect(Number(rows.rows[0].count)).toBe(0);
  });

  it('concurrent reversals of the same original: exactly one succeeds', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        reverseEntry({ entryId: dep.entryId, reason: 'race', actorId: userId })
          .then(() => 'ok')
          .catch((e: Error) => {
            const m = e.message || '';
            if (m.includes('one_reversal_per_original') || m.includes('duplicate key')) {
              return 'dup';
            }
            return `other: ${m}`;
          })
      )
    );

    expect(results.filter((r) => r === 'ok').length).toBe(1);
    expect(results.filter((r) => r === 'dup').length).toBe(9);
    expect(await getStudentBalance(studentAId)).toBe(0n);

    const rows = await pool.query(
      "SELECT COUNT(*) FROM ledger_entries WHERE entry_type = 'REVERSAL' AND student_id = $1",
      [studentAId]
    );
    expect(Number(rows.rows[0].count)).toBe(1);
  });

  it('reversal + new deposit: ledger sums correctly', async () => {
    const { schoolId, studentAId, userId } = await seedBasicOrg();
    const dep1 = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 1000,
    });
    await reverseEntry({ entryId: dep1.entryId, reason: 'wrong', actorId: userId });
    await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 500,
    });

    expect(await getStudentBalance(studentAId)).toBe(500n);
  });
});