import { pool } from '../db/pool';

export interface CreateFeeBillInput {
  studentId: number | string;
  termId: number | string;
  actorId: number | string;
}

export interface FeeBillRow {
  feeBillId: string;
  studentId: string;
  termId: string;
  feeStructureId: string | null;
  amountMinor: number;
}

export async function createFeeBill(input: CreateFeeBillInput): Promise<FeeBillRow> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Find the student — school and grade determine which fee_structure applies
    const s = await client.query(
      `SELECT school_id, grade_level_id FROM students WHERE student_id = $1`,
      [input.studentId]
    );
    if (s.rows.length === 0) {
      throw new Error(`createFeeBill: student ${input.studentId} not found`);
    }
    const student = s.rows[0];
    if (student.grade_level_id === null) {
      throw new Error('createFeeBill: student has no grade_level_id');
    }

    // 2. Find the latest fee_structure for that school/term/grade.
    //    Highest version wins — if the school changed the amount by creating v2,
    //    new bills use v2.
    const fs = await client.query(
      `SELECT fee_structure_id, amount_minor
       FROM fee_structures
       WHERE school_id = $1 AND term_id = $2 AND grade_level_id = $3
       ORDER BY version DESC
       LIMIT 1`,
      [student.school_id, input.termId, student.grade_level_id]
    );
    if (fs.rows.length === 0) {
      throw new Error(
        `createFeeBill: no fee_structure for school ${student.school_id}, term ${input.termId}, grade ${student.grade_level_id}`
      );
    }
    const structure = fs.rows[0];

    // 3. Freeze the amount into the bill. This is a copy — the bill does NOT
    //    depend on the fee_structure afterwards. Changing the fee_structure
    //    later (creating v2) does NOT change this bill.
    const b = await client.query(
      `INSERT INTO fee_bills
         (student_id, term_id, fee_structure_id, amount_minor, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING fee_bill_id, student_id, term_id, fee_structure_id, amount_minor`,
      [input.studentId, input.termId, structure.fee_structure_id, structure.amount_minor, input.actorId]
    );

    await client.query('COMMIT');
    const row = b.rows[0];
    return {
      feeBillId: String(row.fee_bill_id),
      studentId: String(row.student_id),
      termId: String(row.term_id),
      feeStructureId: row.fee_structure_id ? String(row.fee_structure_id) : null,
      amountMinor: Number(row.amount_minor),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}