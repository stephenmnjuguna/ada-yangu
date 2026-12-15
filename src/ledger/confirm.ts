import { pool } from '../db/pool';

export interface ConfirmAllocation {
  studentId: number | string;
  amountMinor: number;
  feeBillId?: number | string | null;
  notes?: string;
}

export interface ConfirmPaymentInput {
  paymentId: number | string;
  allocations: ConfirmAllocation[];
  actorId: number | string;
}

export interface ConfirmPaymentResult {
  paymentId: string;
  allocations: Array<{ allocationId: string; studentId: string; amountMinor: number }>;
  ledgerEntries: Array<{ entryId: string; studentId: string; amountMinor: number }>;
}

export async function confirmPayment(input: ConfirmPaymentInput): Promise<ConfirmPaymentResult> {
  if (!Array.isArray(input.allocations) || input.allocations.length === 0) {
    throw new Error('confirmPayment: allocations must be a non-empty array');
  }
  for (const a of input.allocations) {
    if (!Number.isInteger(a.amountMinor) || a.amountMinor <= 0) {
      throw new Error('confirmPayment: every allocation.amountMinor must be a positive integer');
    }
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Lock the payment row. This is the read-then-write pattern that needs FOR UPDATE.
    const p = await client.query(
      `SELECT payment_id, school_id, amount_minor, allocation_status
              FROM incoming_payments WHERE payment_id = $1`,
      [input.paymentId]
    );
    if (p.rows.length === 0) {
      throw new Error(`confirmPayment: payment ${input.paymentId} not found`);
    }
    const payment = p.rows[0];

    if (payment.allocation_status === 'FULLY_ALLOCATED') {
      throw new Error('confirmPayment: payment already fully allocated');
    }

    // 2. Lock affected student rows in ascending ID order (deadlock prevention).
    const studentIds = Array.from(new Set(input.allocations.map((a) => Number(a.studentId))))
      .sort((x, y) => x - y);
    const s = await client.query(
      `SELECT student_id FROM students
       WHERE student_id = ANY($1::bigint[]) AND school_id = $2
       ORDER BY student_id ASC
       FOR UPDATE`,
      [studentIds, payment.school_id]
    );
    if (s.rows.length !== studentIds.length) {
      throw new Error('confirmPayment: one or more students not found in payment school');
    }

    // 3. Insert allocations and their ledger entries.
    const allocations: ConfirmPaymentResult['allocations'] = [];
    const ledgerEntries: ConfirmPaymentResult['ledgerEntries'] = [];

    for (const alloc of input.allocations) {
      const a = await client.query(
        `INSERT INTO payment_allocations
           (payment_id, student_id, fee_bill_id, amount_minor, allocated_by, notes)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING allocation_id, student_id, amount_minor`,
        [
          input.paymentId,
          Number(alloc.studentId),
          alloc.feeBillId ?? null,
          alloc.amountMinor,
          input.actorId,
          alloc.notes ?? null,
        ]
      );
      const allocationId = a.rows[0].allocation_id;
      allocations.push({
        allocationId: String(allocationId),
        studentId: String(a.rows[0].student_id),
        amountMinor: Number(a.rows[0].amount_minor),
      });

      const e = await client.query(
        `INSERT INTO ledger_entries
           (school_id, student_id, entry_type, amount_minor, payment_allocation_id, created_by)
         VALUES ($1, $2, 'DEPOSIT', $3, $4, $5)
         RETURNING entry_id, student_id, amount_minor`,
        [payment.school_id, Number(alloc.studentId), alloc.amountMinor, allocationId, input.actorId]
      );
      ledgerEntries.push({
        entryId: String(e.rows[0].entry_id),
        studentId: String(e.rows[0].student_id),
        amountMinor: Number(e.rows[0].amount_minor),
      });
    }

    // 4. Mark payment as matched (allocation_status updates via trigger).
    await client.query(
      `UPDATE incoming_payments
       SET matching_status = 'MATCHED', reviewed_by = $2, reviewed_at = now()
       WHERE payment_id = $1`,
      [input.paymentId, input.actorId]
    );

    await client.query('COMMIT');
    return {
      paymentId: String(input.paymentId),
      allocations,
      ledgerEntries,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}