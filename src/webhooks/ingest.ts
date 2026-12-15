import { createHash } from 'node:crypto';
import { pool } from '../db/pool';

export interface IngestInput {
  provider?: string;
  externalEventId: string;
  businessShortCode: string;
  externalRef: string;
  amountMinor: number;
  schoolId: number | string;
  payerPhone: string | null;
  accountReference: string | null;
  rawPayload: Record<string, unknown>;
}

export interface IngestResult {
  eventId: string;
  paymentId: string;
  wasDuplicate: boolean;
  providerEventWasDuplicate: boolean;
}

export async function ingestPaymentEvent(input: IngestInput): Promise<IngestResult> {
  const provider = input.provider ?? 'MPESA';

  if (!input.externalEventId || input.externalEventId.trim().length === 0) {
    throw new Error('ingestPaymentEvent: externalEventId required');
  }
  if (!input.externalRef || input.externalRef.trim().length === 0) {
    throw new Error('ingestPaymentEvent: externalRef required');
  }
  if (!input.businessShortCode || input.businessShortCode.trim().length === 0) {
    throw new Error('ingestPaymentEvent: businessShortCode required');
  }
  if (!Number.isInteger(input.amountMinor) || input.amountMinor <= 0) {
    throw new Error('ingestPaymentEvent: amountMinor must be a positive integer');
  }

  const payloadHash = createHash('sha256')
    .update(JSON.stringify(input.rawPayload))
    .digest('hex');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Idempotent event insert on (provider, external_event_id).
    let eventId: string;
    let providerEventWasDuplicate = false;

    const evInsert = await client.query(
      `INSERT INTO provider_events
         (provider, external_event_id, business_short_code, payload_hash, raw_payload)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (provider, external_event_id) DO NOTHING
       RETURNING event_id`,
      [provider, input.externalEventId, input.businessShortCode, payloadHash, input.rawPayload]
    );

    if (evInsert.rows.length > 0) {
      eventId = String(evInsert.rows[0].event_id);
    } else {
      providerEventWasDuplicate = true;
      const existing = await client.query(
        `SELECT event_id, payload_hash FROM provider_events
         WHERE provider = $1 AND external_event_id = $2`,
        [provider, input.externalEventId]
      );
      if (existing.rows[0].payload_hash !== payloadHash) {
        throw new Error(
          `ingestPaymentEvent: duplicate event ${input.externalEventId} with inconsistent payload`
        );
      }
      eventId = String(existing.rows[0].event_id);
    }

    // 2. Idempotent payment insert on (provider, business_short_code, external_ref).
    let paymentId: string;
    let wasDuplicate = false;

    const payInsert = await client.query(
      `INSERT INTO incoming_payments
         (school_id, provider, business_short_code, external_ref, amount_minor,
          payer_phone, account_reference, raw_event_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (provider, business_short_code, external_ref) DO NOTHING
       RETURNING payment_id`,
      [
        input.schoolId,
        provider,
        input.businessShortCode,
        input.externalRef,
        input.amountMinor,
        input.payerPhone,
        input.accountReference,
        eventId,
      ]
    );

    if (payInsert.rows.length > 0) {
      paymentId = String(payInsert.rows[0].payment_id);
    } else {
      wasDuplicate = true;
      const existing = await client.query(
        `SELECT payment_id FROM incoming_payments
         WHERE provider = $1 AND business_short_code = $2 AND external_ref = $3`,
        [provider, input.businessShortCode, input.externalRef]
      );
      paymentId = String(existing.rows[0].payment_id);
    }

    await client.query('COMMIT');
    return { eventId, paymentId, wasDuplicate, providerEventWasDuplicate };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}