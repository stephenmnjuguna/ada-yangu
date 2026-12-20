import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg, insertPayment } from './org-helpers';
import { createFeeStructure } from '../../src/billing/feeStructure';
import { createFeeBill } from '../../src/billing/feeBill';
import { confirmPayment } from '../../src/ledger/confirm';
import { runSilenceAlerts } from '../../src/jobs/silence_alert';

const DAY_MS = 24 * 60 * 60 * 1000;

async function truncateAll() {
  await pool.query(`TRUNCATE sms_outbox, statement_tokens, payment_allocations,
    ledger_entries, incoming_payments, provider_events, fee_adjustments, fee_bills,
    fee_structures, student_guardians, guardians, students, sessions, users,
    grade_levels, academic_terms, schools RESTART IDENTITY CASCADE`);
}

describe('runSilenceAlerts', () => {
  beforeEach(async () => { await truncateAll(); });

  it('silent student with prior payment gets a silence_nudge SMS in outbox', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'SILENT-PAY', amountMinor: 500,
      payerPhone: '254700000888',
    });
    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    // Move time 15 days forward — the deposit is now "silent"
    const future = Date.now() + 15 * DAY_MS;
    const res = await runSilenceAlerts(schoolId, future);

    expect(res.scanned).toBe(1);
    expect(res.enqueued).toBe(1);

    const outbox = await pool.query(
      `SELECT phone, template_name, status, body FROM sms_outbox
       WHERE template_name = 'silence_nudge'`
    );
    expect(outbox.rows.length).toBe(1);
    expect(outbox.rows[0].phone).toBe('254700000888');
    expect(outbox.rows[0].status).toBe('PENDING');
    expect(outbox.rows[0].body).toContain('KES 1,500');   // balance after 500 paid of 2000
  });

  it('active student (recent payment) gets no nudge', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'ACTIVE-PAY', amountMinor: 500,
      payerPhone: '254700000888',
    });
    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    const res = await runSilenceAlerts(schoolId);   // now, not future
    expect(res.scanned).toBe(0);
    expect(res.enqueued).toBe(0);
  });

  it('cooldown: a second run inside 7 days enqueues nothing', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });
    const { paymentId } = await insertPayment({
      schoolId, externalRef: 'COOLDOWN-PAY', amountMinor: 500,
      payerPhone: '254700000888',
    });
    await confirmPayment({
      paymentId, actorId: userId,
      allocations: [{ studentId: studentAId, amountMinor: 500 }],
    });

    const future = Date.now() + 15 * DAY_MS;
    const first = await runSilenceAlerts(schoolId, future);
    expect(first.enqueued).toBe(1);

    const second = await runSilenceAlerts(schoolId, future + 1000); // 1 second later
    expect(second.enqueued).toBe(0);
    expect(second.skippedCooldown).toBe(1);

    const outbox = await pool.query(
      "SELECT COUNT(*) FROM sms_outbox WHERE template_name = 'silence_nudge'"
    );
    expect(Number(outbox.rows[0].count)).toBe(1);
  });

  it('NO_ACTIVITY student (never paid) is not nudged — no phone to send to', async () => {
    const { schoolId, termId, gradeId, studentAId, studentBId, userId } = await seedBasicOrg();
    await pool.query('DELETE FROM students WHERE student_id = $1', [studentBId]);
    await createFeeStructure({ schoolId, termId, gradeLevelId: gradeId, amountMinor: 2000, actorId: userId });
    await createFeeBill({ studentId: studentAId, termId, actorId: userId });

    const res = await runSilenceAlerts(schoolId);
    expect(res.scanned).toBe(0);        // no SILENT students
    expect(res.enqueued).toBe(0);
  });
});