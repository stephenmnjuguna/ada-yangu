import { pool } from '../db/pool';

export interface EnqueueSmsInput {
  phone: string;
  body: string;
  templateName: string;
  context?: Record<string, unknown>;
}

export interface OutboxRow {
  outboxId: string;
  phone: string;
  body: string;
  templateName: string;
  status: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
  attempts: number;
  createdAt: Date;
}

function validatePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 9) throw new Error('outbox: phone number too short');
  if (digits.length > 15) throw new Error('outbox: phone number too long');
  return digits;
}

export async function enqueueSms(input: EnqueueSmsInput): Promise<{ outboxId: string }> {
  if (!input.body || input.body.length === 0) {
    throw new Error('outbox: body is required');
  }
  if (input.body.length > 160) {
    throw new Error(`outbox: body too long (${input.body.length} > 160)`);
  }
  const phone = validatePhone(input.phone);

  const r = await pool.query(
    `INSERT INTO sms_outbox (phone, body, template_name, context_json)
     VALUES ($1, $2, $3, $4)
     RETURNING outbox_id`,
    [phone, input.body, input.templateName, input.context ?? null]
  );
  return { outboxId: String(r.rows[0].outbox_id) };
}

// Log-only sender — prints to stdout and marks the row SENT.
// Replace with a real provider (Africa's Talking, Safaricom Bulk SMS) later —
// the outbox contract does not change.
export async function processOutboxLogOnly(limit = 20): Promise<{
  processed: number;
  sent: number;
  failed: number;
}> {
  const pending = await pool.query(
    `SELECT outbox_id, phone, body FROM sms_outbox
     WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT $1`,
    [limit]
  );

  let sent = 0;
  let failed = 0;

  for (const row of pending.rows) {
    try {
      // eslint-disable-next-line no-console
      console.log(`[SMS LOG] to=${row.phone} body="${row.body}"`);
      await pool.query(
        `UPDATE sms_outbox
         SET status = 'SENT', attempts = attempts + 1,
             last_attempt_at = now(), sent_at = now(),
             provider_message_id = $2
         WHERE outbox_id = $1`,
        [row.outbox_id, `log-${Date.now()}`]
      );
      sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await pool.query(
        `UPDATE sms_outbox
         SET status = CASE WHEN attempts >= 3 THEN 'FAILED' ELSE 'PENDING' END,
             attempts = attempts + 1,
             last_attempt_at = now(),
             last_error = $2
         WHERE outbox_id = $1`,
        [row.outbox_id, message]
      );
      failed++;
    }
  }

  return { processed: pending.rows.length, sent, failed };
}

export async function listOutbox(status?: OutboxRow['status']): Promise<OutboxRow[]> {
  const q = status
    ? await pool.query(
        `SELECT outbox_id, phone, body, template_name, status, attempts, created_at
         FROM sms_outbox WHERE status = $1 ORDER BY created_at ASC`,
        [status]
      )
    : await pool.query(
        `SELECT outbox_id, phone, body, template_name, status, attempts, created_at
         FROM sms_outbox ORDER BY created_at ASC`
      );

  return q.rows.map((r) => ({
    outboxId: String(r.outbox_id),
    phone: r.phone,
    body: r.body,
    templateName: r.template_name,
    status: r.status,
    attempts: Number(r.attempts),
    createdAt: new Date(r.created_at),
  }));
}