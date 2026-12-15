import { pool } from '../db/pool';

export interface StudentBalance {
  studentId: string;
  obligationMinor: bigint;
  paidMinor: bigint;
  balanceMinor: bigint;
}

export async function computeStudentBalance(
  studentId: number | string
): Promise<StudentBalance> {
  const billsResult = await pool.query(
    `SELECT COALESCE(SUM(amount_minor), 0)::bigint AS bills_sum
     FROM fee_bills WHERE student_id = $1`,
    [studentId]
  );

  const adjResult = await pool.query(
    `SELECT COALESCE(SUM(fa.amount_minor), 0)::bigint AS adj_sum
     FROM fee_adjustments fa
     JOIN fee_bills fb ON fb.fee_bill_id = fa.fee_bill_id
     WHERE fb.student_id = $1`,
    [studentId]
  );

  const paidResult = await pool.query(
    `SELECT COALESCE(SUM(amount_minor), 0)::bigint AS paid
     FROM ledger_entries
     WHERE student_id = $1 AND entry_type IN ('DEPOSIT', 'REVERSAL')`,
    [studentId]
  );

  const obligation =
    BigInt(billsResult.rows[0].bills_sum) + BigInt(adjResult.rows[0].adj_sum);
  const paid = BigInt(paidResult.rows[0].paid);
  const balance = obligation - paid;

  return {
    studentId: String(studentId),
    obligationMinor: obligation,
    paidMinor: paid,
    balanceMinor: balance,
  };
}