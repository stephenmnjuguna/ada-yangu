import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { pool } from './helpers';
import {
  seedBasicOrg,
  insertPayment,
  insertLedgerDeposit,
  insertLedgerReversal,
  getStudentBalance,
} from './org-helpers';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('Phase 1 - four-table schema invariants', () => {
  beforeEach(async () => { await truncateAll(); });
  afterAll(async () => { await pool.end(); });

  it('1. append-only: ledger_entries UPDATE and DELETE rejected', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const { entryId } = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    await expect(
      pool.query('UPDATE ledger_entries SET amount_minor = 9999 WHERE entry_id = $1', [entryId])
    ).rejects.toThrow(/append-only/);
    await expect(
      pool.query('DELETE FROM ledger_entries WHERE entry_id = $1', [entryId])
    ).rejects.toThrow(/append-only/);
  });

  it('2. reversal offsets without deleting (balance = 0, both rows survive)', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    await insertLedgerReversal({
      schoolId, studentId: studentAId, amountMinor: -2000,
      reversesEntryId: dep.entryId, notes: 'wrong student',
    });
    expect(await getStudentBalance(studentAId)).toBe(0n);
    const r = await pool.query(
      'SELECT COUNT(*) FROM ledger_entries WHERE student_id = $1', [studentAId]
    );
    expect(Number(r.rows[0].count)).toBe(2);
  });

  it('3. duplicate external_ref on incoming_payments rejected (sequential)', async () => {
    const { schoolId } = await seedBasicOrg();
    await insertPayment({ schoolId, externalRef: 'DUP-1', amountMinor: 2000 });
    await expect(
      insertPayment({ schoolId, externalRef: 'DUP-1', amountMinor: 2000 })
    ).rejects.toThrow(/duplicate key/);
  });

  it('4. 50 concurrent incoming_payments -> all 50 rows survive', async () => {
    const { schoolId } = await seedBasicOrg();
    await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        insertPayment({ schoolId, externalRef: `CONC-${i}`, amountMinor: 1000 })
      )
    );
    const r = await pool.query(
      'SELECT COUNT(*) FROM incoming_payments WHERE external_ref LIKE $1', ['CONC-%']
    );
    expect(Number(r.rows[0].count)).toBe(50);
  });

  it('5. 20 concurrent inserts with SAME external_ref -> exactly one succeeds', async () => {
    const { schoolId } = await seedBasicOrg();
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        insertPayment({ schoolId, externalRef: 'SAME-1', amountMinor: 1000 })
          .then(() => 'ok')
          .catch((e: { code?: string }) => (e.code === '23505' ? 'dup' : 'err'))
      )
    );
    expect(results.filter((r) => r === 'ok').length).toBe(1);
    expect(results.filter((r) => r === 'dup').length).toBe(19);
  });

  it('6. second reversal of same original rejected', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    await insertLedgerReversal({
      schoolId, studentId: studentAId, amountMinor: -2000,
      reversesEntryId: dep.entryId, notes: 'first',
    });
    await expect(
      insertLedgerReversal({
        schoolId, studentId: studentAId, amountMinor: -2000,
        reversesEntryId: dep.entryId, notes: 'second',
      })
    ).rejects.toThrow(/one_reversal_per_original|duplicate key/);
  });

  it('7. DEPOSIT must be positive (CHECK)', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    await expect(
      pool.query(
        `INSERT INTO ledger_entries (school_id, student_id, entry_type, amount_minor)
         VALUES ($1, $2, 'DEPOSIT', -100)`,
        [schoolId, studentAId]
      )
    ).rejects.toThrow(/ledger_sign_check/);
  });

  it('8. reversal amount must equal negative of original (trigger)', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    await expect(
      insertLedgerReversal({
        schoolId, studentId: studentAId, amountMinor: -1500,
        reversesEntryId: dep.entryId, notes: 'partial',
      })
    ).rejects.toThrow(/must equal negative of original/);
  });

  it('9. a reversal cannot itself be reversed', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const dep = await insertLedgerDeposit({
      schoolId, studentId: studentAId, amountMinor: 2000,
    });
    const rev = await insertLedgerReversal({
      schoolId, studentId: studentAId, amountMinor: -2000,
      reversesEntryId: dep.entryId, notes: 'first',
    });
    await expect(
      insertLedgerReversal({
        schoolId, studentId: studentAId, amountMinor: 2000,
        reversesEntryId: rev.entryId, notes: 're-reverse',
      })
    ).rejects.toThrow(/cannot itself be reversed/);
  });

  it('10. allocation sum must not exceed payment amount', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'ALLOC-1', amountMinor: 500,
    });
    await pool.query(
      `INSERT INTO payment_allocations (payment_id, student_id, amount_minor)
       VALUES ($1, $2, 300)`, [paymentId, studentAId]
    );
    await expect(
      pool.query(
        `INSERT INTO payment_allocations (payment_id, student_id, amount_minor)
         VALUES ($1, $2, 300)`, [paymentId, studentAId]
      )
    ).rejects.toThrow(/exceed payment amount/);
  });

  it('11. split allocation across two siblings works; status becomes FULLY_ALLOCATED', async () => {
    const { schoolId, studentAId, studentBId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'SPLIT-1', amountMinor: 500,
    });
    await pool.query(
      `INSERT INTO payment_allocations (payment_id, student_id, amount_minor)
       VALUES ($1, $2, 300)`, [paymentId, studentAId]
    );
    await pool.query(
      `INSERT INTO payment_allocations (payment_id, student_id, amount_minor)
       VALUES ($1, $2, 200)`, [paymentId, studentBId]
    );
    const r = await pool.query(
      'SELECT allocation_status FROM incoming_payments WHERE payment_id = $1', [paymentId]
    );
    expect(r.rows[0].allocation_status).toBe('FULLY_ALLOCATED');
  });

  it('12. rejected match does not delete the payment; status becomes UNMATCHED', async () => {
    const { schoolId } = await seedBasicOrg();
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'REJ-1', amountMinor: 200,
    });
    await pool.query(
      `UPDATE incoming_payments SET matching_status = 'UNMATCHED' WHERE payment_id = $1`,
      [paymentId]
    );
    const r = await pool.query(
      'SELECT payment_id, matching_status FROM incoming_payments WHERE payment_id = $1',
      [paymentId]
    );
    expect(r.rows.length).toBe(1);
    expect(r.rows[0].matching_status).toBe('UNMATCHED');
  });
});