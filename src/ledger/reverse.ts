import { pool } from '../db/pool';

export interface ReverseEntryInput {
  entryId: number | string;
  reason: string;
  actorId: number | string;
}

export interface ReverseEntryResult {
  reversalEntryId: string;
  reversesEntryId: string;
  studentId: string;
  amountMinor: number;
}

export async function reverseEntry(input: ReverseEntryInput): Promise<ReverseEntryResult> {
  if (typeof input.reason !== 'string' || input.reason.trim().length === 0) {
    throw new Error('reverseEntry: reason is required and must be non-empty');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orig = await client.query(
      `SELECT entry_id, school_id, student_id, entry_type, amount_minor
       FROM ledger_entries WHERE entry_id = $1
       FOR UPDATE`,
      [input.entryId]
    );
    if (orig.rows.length === 0) {
      throw new Error(`reverseEntry: entry ${input.entryId} not found`);
    }
    const original = orig.rows[0];

    if (original.entry_type === 'REVERSAL') {
      throw new Error('reverseEntry: a reversal cannot itself be reversed');
    }

    const rev = await client.query(
      `INSERT INTO ledger_entries
         (school_id, student_id, entry_type, amount_minor,
          reverses_entry_id, created_by, notes)
       VALUES ($1, $2, 'REVERSAL', $3, $4, $5, $6)
       RETURNING entry_id, student_id, amount_minor`,
      [
        original.school_id,
        original.student_id,
        -original.amount_minor,
        original.entry_id,
        input.actorId,
        input.reason.trim(),
      ]
    );

    await client.query('COMMIT');
    return {
      reversalEntryId: String(rev.rows[0].entry_id),
      reversesEntryId: String(original.entry_id),
      studentId: String(rev.rows[0].student_id),
      amountMinor: Number(rev.rows[0].amount_minor),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}