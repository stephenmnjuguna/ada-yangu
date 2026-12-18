import { pool } from '../db/pool';

export interface StatementEntry {
  entryId: string;
  entryType: string;
  amountMinor: number;
  externalRef: string | null;
  receivedAt: string;
  notes: string | null;
}

export interface StudentStatement {
  student: {
    studentId: string;
    admissionNo: string;
    name: string;
  };
  school: {
    name: string;
  };
  obligationMinor: string;
  paidMinor: string;
  balanceMinor: string;
  entries: StatementEntry[];
  generatedAt: string;
}

// Read-only view for the parent portal. Deliberately narrow:
// no phone numbers, no other students, no internal statuses.
export async function getStudentStatement(
  studentId: number | string
): Promise<StudentStatement> {
  const s = await pool.query(
    `SELECT st.student_id, st.admission_no, st.name AS student_name,
            sc.name AS school_name
     FROM students st
     JOIN schools sc ON sc.school_id = st.school_id
     WHERE st.student_id = $1`,
    [studentId]
  );
  if (s.rows.length === 0) {
    throw new Error(`getStudentStatement: student ${studentId} not found`);
  }
  const student = s.rows[0];

  const bills = await pool.query(
    `SELECT COALESCE(SUM(amount_minor), 0)::bigint AS total
     FROM fee_bills WHERE student_id = $1`,
    [studentId]
  );
  const adjustments = await pool.query(
    `SELECT COALESCE(SUM(fa.amount_minor), 0)::bigint AS total
     FROM fee_adjustments fa
     JOIN fee_bills fb ON fb.fee_bill_id = fa.fee_bill_id
     WHERE fb.student_id = $1`,
    [studentId]
  );
  const paid = await pool.query(
    `SELECT COALESCE(SUM(amount_minor), 0)::bigint AS total
     FROM ledger_entries
     WHERE student_id = $1 AND entry_type IN ('DEPOSIT', 'REVERSAL')`,
    [studentId]
  );

  const obligation =
    BigInt(bills.rows[0].total) + BigInt(adjustments.rows[0].total);
  const paidTotal = BigInt(paid.rows[0].total);
  const balance = obligation - paidTotal;

  const entries = await pool.query(
    `SELECT le.entry_id, le.entry_type, le.amount_minor, le.created_at,
            le.notes, ip.external_ref
     FROM ledger_entries le
     LEFT JOIN payment_allocations pa ON pa.allocation_id = le.payment_allocation_id
     LEFT JOIN incoming_payments ip ON ip.payment_id = pa.payment_id
     WHERE le.student_id = $1
     ORDER BY le.created_at DESC, le.entry_id DESC`,
    [studentId]
  );

  return {
    student: {
      studentId: String(student.student_id),
      admissionNo: student.admission_no,
      name: student.student_name,
    },
    school: { name: student.school_name },
    obligationMinor: obligation.toString(),
    paidMinor: paidTotal.toString(),
    balanceMinor: balance.toString(),
    entries: entries.rows.map((r) => ({
      entryId: String(r.entry_id),
      entryType: r.entry_type,
      amountMinor: Number(r.amount_minor),
      externalRef: r.external_ref ?? null,
      receivedAt: new Date(r.created_at).toISOString(),
      notes: r.notes ?? null,
    })),
    generatedAt: new Date().toISOString(),
  };
}