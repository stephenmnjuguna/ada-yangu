import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg, insertPayment } from './org-helpers';
import { createStatementToken, validateStatementToken, revokeStatementToken } from '../../src/statement/token';
import { getStudentStatement } from '../../src/ledger/statement';
import { createFeeStructure } from '../../src/billing/feeStructure';
import { createFeeBill } from '../../src/billing/feeBill';
import { confirmPayment } from '../../src/ledger/confirm';

async function truncateAll() {
  await pool.query(`TRUNCATE statement_tokens, payment_allocations, ledger_entries,
    incoming_payments, provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, sessions, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('statement tokens', () => {
  beforeEach(async () => { await truncateAll(); });

  it('create + validate round-trip', async () => {
    const { studentAId, userId } = await seedBasicOrg();
    const created = await createStatementToken({ studentId: studentAId, createdBy: userId });
    expect(created.token).toMatch(/^[0-9a-f]{64}$/);

    const v = await validateStatementToken(created.token);
    expect(v).not.toBeNull();
    expect(v!.studentId).toBe(String(studentAId));
  });

  it('stores hash, not raw token', async () => {
    const { studentAId } = await seedBasicOrg();
    const created = await createStatementToken({ studentId: studentAId });
    const r = await pool.query('SELECT token_hash FROM statement_tokens WHERE token_id = $1', [created.tokenId]);
    expect(r.rows[0].token_hash).not.toBe(created.token);
    expect(r.rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('validate returns null for unknown token', async () => {
    expect(await validateStatementToken('a'.repeat(64))).toBeNull();
  });

  it('validate returns null for malformed token', async () => {
    expect(await validateStatementToken('not-a-token')).toBeNull();
    expect(await validateStatementToken('')).toBeNull();
    expect(await validateStatementToken(null)).toBeNull();
  });

  it('validate returns null when expired', async () => {
    const { studentAId } = await seedBasicOrg();
    const created = await createStatementToken({ studentId: studentAId });
    await pool.query(
      `UPDATE statement_tokens SET expires_at = now() - interval '1 hour' WHERE token_id = $1`,
      [created.tokenId]
    );
    expect(await validateStatementToken(created.token)).toBeNull();
  });

  it('validate returns null when revoked', async () => {
    const { studentAId } = await seedBasicOrg();
    const created = await createStatementToken({ studentId: studentAId });
    expect(await revokeStatementToken(created.token)).toBe(true);
    expect(await validateStatementToken(created.token)).toBeNull();
  });

  it('validate succeeds twice (reusable until expiry)', async () => {
    const { studentAId } = await seedBasicOrg();
    const created = await createStatementToken({ studentId: studentAId });
    expect(await validateStatementToken(created.token)).not.toBeNull();
    expect(await validateStatementToken(created.token)).not.toBeNull();
    const r = await pool.query('SELECT access_count FROM statement_tokens WHERE token_id = $1', [created.tokenId]);
    expect(Number(r.rows[0].access_count)).toBe(2);
  });
});

describe('getStudentStatement', () => {
  beforeEach(async () => { await truncateAll(); });

  it('empty student: obligation 0, paid 0, no entries', async () => {
    const { studentAId } = await seedBasicOrg();
    const st = await getStudentStatement(studentAId);
    expect(st.obligationMinor).toBe('0');
    expect(st.paidMinor).toBe('0');
    expect(st.balanceMinor).toBe('0');
    expect(st.entries).toEqual([]);
    expect(st.student.admissionNo).toBe('ADM001');
    expect(st.school.name).toBe('Kwa Njenga Primary');
  });

  it('bill 2000 + payment 500: balance 1500 and one entry with M-Pesa ref', async () => {
    const { schoolId, termId, gradeId, studentAId, userId } = await seedBasicOrg();
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'STMT-REF-1', amountMinor: 500, accountReference: 'ADM001',
    });
    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    const st = await getStudentStatement(studentAId);
    expect(st.obligationMinor).toBe('2000');
    expect(st.paidMinor).toBe('500');
    expect(st.balanceMinor).toBe('1500');
    expect(st.entries.length).toBe(1);
    expect(st.entries[0].externalRef).toBe('STMT-REF-1');
    expect(st.entries[0].amountMinor).toBe(500);
    expect(st.entries[0].entryType).toBe('DEPOSIT');
  });

  it('statement does not leak other students', async () => {
    const { studentAId, studentBId } = await seedBasicOrg();
    const st = await getStudentStatement(studentAId);
    expect(st.student.studentId).toBe(String(studentAId));
    expect(st.student.studentId).not.toBe(String(studentBId));
    expect(JSON.stringify(st)).not.toContain('Wanjiku B');
  });
});