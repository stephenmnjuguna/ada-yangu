import { pool } from './helpers';

export async function seedBasicOrg() {
  const school = await pool.query(
    `INSERT INTO schools (name, paybill_shortcode)
     VALUES ('Kwa Njenga Primary', '123456') RETURNING school_id`
  );
  const schoolId = school.rows[0].school_id;

  const term = await pool.query(
    `INSERT INTO academic_terms (school_id, name, start_date, end_date, is_active)
     VALUES ($1, 'Term 1 2026', '2026-01-05', '2026-04-03', true) RETURNING term_id`,
    [schoolId]
  );
  const termId = term.rows[0].term_id;

  const grade = await pool.query(
    `INSERT INTO grade_levels (code, name, sort_order)
     VALUES ('LOWER_PRIMARY', 'Lower Primary', 2)
     ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name
     RETURNING grade_level_id`
  );
  const gradeId = grade.rows[0].grade_level_id;

  const studentA = await pool.query(
    `INSERT INTO students (school_id, admission_no, name, grade_level_id)
     VALUES ($1, 'ADM001', 'Wanjiku A', $2) RETURNING student_id`,
    [schoolId, gradeId]
  );
  const studentAId = studentA.rows[0].student_id;

  const studentB = await pool.query(
    `INSERT INTO students (school_id, admission_no, name, grade_level_id)
     VALUES ($1, 'ADM002', 'Wanjiku B', $2) RETURNING student_id`,
    [schoolId, gradeId]
  );
  const studentBId = studentB.rows[0].student_id;

  const bursar = await pool.query(
    `INSERT INTO users (school_id, role, name)
     VALUES ($1, 'BURSAR', 'Bursar One') RETURNING user_id`,
    [schoolId]
  );
  const userId = bursar.rows[0].user_id;

  return { schoolId, termId, gradeId, studentAId, studentBId, userId };
}

export async function insertPayment(opts: {
  schoolId: number;
  externalRef: string;
  amountMinor: number;
  accountReference?: string;
  payerPhone?: string;
}): Promise<{ paymentId: string }> {
  const r = await pool.query(
    `INSERT INTO incoming_payments
       (school_id, business_short_code, external_ref, amount_minor,
        payer_phone, account_reference)
     VALUES ($1, '123456', $2, $3, $4, $5)
     RETURNING payment_id`,
    [
      opts.schoolId,
      opts.externalRef,
      opts.amountMinor,
      opts.payerPhone ?? '254700000001',
      opts.accountReference ?? 'ADM001',
    ]
  );
  return { paymentId: r.rows[0].payment_id };
}

export async function insertLedgerDeposit(opts: {
  schoolId: number;
  studentId: number;
  amountMinor: number;
  paymentAllocationId?: string | null;
}): Promise<{ entryId: string }> {
  const r = await pool.query(
    `INSERT INTO ledger_entries
       (school_id, student_id, entry_type, amount_minor, payment_allocation_id)
     VALUES ($1, $2, 'DEPOSIT', $3, $4)
     RETURNING entry_id`,
    [opts.schoolId, opts.studentId, opts.amountMinor, opts.paymentAllocationId ?? null]
  );
  return { entryId: r.rows[0].entry_id };
}

export async function insertLedgerReversal(opts: {
  schoolId: number;
  studentId: number;
  amountMinor: number;
  reversesEntryId: string;
  notes?: string;
}): Promise<{ entryId: string }> {
  const r = await pool.query(
    `INSERT INTO ledger_entries
       (school_id, student_id, entry_type, amount_minor, reverses_entry_id, notes)
     VALUES ($1, $2, 'REVERSAL', $3, $4, $5)
     RETURNING entry_id`,
    [opts.schoolId, opts.studentId, opts.amountMinor, opts.reversesEntryId, opts.notes ?? null]
  );
  return { entryId: r.rows[0].entry_id };
}

export async function getStudentBalance(studentId: number): Promise<bigint> {
  const r = await pool.query(
    `SELECT COALESCE(SUM(amount_minor), 0)::bigint AS balance
     FROM ledger_entries WHERE student_id = $1`,
    [studentId]
  );
  return BigInt(r.rows[0].balance);
}