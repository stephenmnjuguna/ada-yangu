import { pool } from '../db/pool';

export type Classification = 'GREEN' | 'AMBER' | 'RED';

export interface ClassifiedPayment {
  paymentId: string;
  amountMinor: number;
  externalRef: string;
  accountReference: string | null;
  payerPhone: string | null;
  receivedAt: string;
  classification: Classification;
  reason: string;
  suggestedStudentIds: string[];
}

export interface QueueCounts {
  green: number;
  amber: number;
  red: number;
}

export interface QueueResult {
  items: ClassifiedPayment[];
  counts: QueueCounts;
}

interface PaymentRow {
  payment_id: number | string;
  school_id: number | string;
  external_ref: string;
  amount_minor: number | string;
  account_reference: string | null;
  payer_phone: string | null;
  received_at: Date;
}

async function classifyRow(payment: PaymentRow): Promise<ClassifiedPayment> {
  const base = {
    paymentId: String(payment.payment_id),
    amountMinor: Number(payment.amount_minor),
    externalRef: payment.external_ref,
    accountReference: payment.account_reference,
    payerPhone: payment.payer_phone,
    receivedAt: payment.received_at.toISOString(),
  };

  // 1. GREEN: account_reference matches an active student's admission_no.
  //    Case-insensitive and trimmed — parents type "adm001" or " ADM001 ".
  if (payment.account_reference) {
    const normalized = payment.account_reference.trim().toUpperCase();
    const s = await pool.query(
      `SELECT student_id FROM students
       WHERE school_id = $1 AND UPPER(admission_no) = $2 AND is_active = true`,
      [payment.school_id, normalized]
    );
    if (s.rows.length > 0) {
      return {
        ...base,
        classification: 'GREEN',
        reason: 'account_reference matches active student admission_no',
        suggestedStudentIds: s.rows.map((r) => String(r.student_id)),
      };
    }
  }

  // 2. AMBER: payer_phone has prior successful allocations to a student.
  //    Most-recently-allocated student first.
  if (payment.payer_phone) {
    const h = await pool.query(
      `SELECT pa.student_id
       FROM payment_allocations pa
       JOIN incoming_payments ip ON ip.payment_id = pa.payment_id
       WHERE ip.school_id = $1 AND ip.payer_phone = $2
       GROUP BY pa.student_id
       ORDER BY MAX(pa.allocated_at) DESC`,
      [payment.school_id, payment.payer_phone]
    );
    if (h.rows.length > 0) {
      return {
        ...base,
        classification: 'AMBER',
        reason: 'payer_phone has prior allocation history',
        suggestedStudentIds: h.rows.map((r) => String(r.student_id)),
      };
    }
  }

  // 3. RED: no match, no history.
  return {
    ...base,
    classification: 'RED',
    reason: 'no admission_no match and no payer_phone history',
    suggestedStudentIds: [],
  };
}

export async function classifyPayment(
  paymentId: number | string
): Promise<ClassifiedPayment> {
  const p = await pool.query(
    `SELECT payment_id, school_id, external_ref, amount_minor,
            account_reference, payer_phone, matching_status, received_at
     FROM incoming_payments WHERE payment_id = $1`,
    [paymentId]
  );
  if (p.rows.length === 0) {
    throw new Error(`classifyPayment: payment ${paymentId} not found`);
  }
  if (p.rows[0].matching_status === 'MATCHED') {
    throw new Error(`classifyPayment: payment ${paymentId} is already matched`);
  }
  return classifyRow(p.rows[0]);
}

export async function listQueue(schoolId: number | string): Promise<QueueResult> {
  const q = await pool.query(
    `SELECT payment_id, school_id, external_ref, amount_minor,
            account_reference, payer_phone, received_at
     FROM incoming_payments
     WHERE school_id = $1 AND matching_status <> 'MATCHED'
     ORDER BY received_at ASC`,
    [schoolId]
  );

  const items: ClassifiedPayment[] = [];
  const counts: QueueCounts = { green: 0, amber: 0, red: 0 };

  for (const row of q.rows) {
    const c = await classifyRow(row);
    items.push(c);
    if (c.classification === 'GREEN') counts.green++;
    else if (c.classification === 'AMBER') counts.amber++;
    else counts.red++;
  }

  return { items, counts };
}