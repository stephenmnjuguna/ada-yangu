// Daraja C2B callback adapter.
// Safaricom's C2B confirmation POST shape is flat (TransactionType, TransID,
// TransAmount, BusinessShortCode, BillRefNumber, MSISDN, ...).
// This file translates that into the provider-agnostic ingestPaymentEvent
// shape (externalEventId, businessShortCode, externalRef, amountMinor, ...)
// and calls it. The ingest function does all the idempotency work; this
// file is purely field translation + school lookup.
//
// Money convention: TransAmount is a string like "50.00" (KES, with
// decimals). Our ledger stores whole KES. Only integer amounts pass.
// Non-integer amounts are rejected — never silently rounded.

import { pool } from '../db/pool';
import { ingestPaymentEvent, IngestResult } from './ingest';

export interface DarajaC2BPayload {
  TransactionType?: string;
  TransID: string;
  TransTime?: string;
  TransAmount: string;
  BusinessShortCode: string;
  BillRefNumber?: string;
  InvoiceNumber?: string;
  OrgAccountBalance?: string;
  ThirdPartyTransID?: string;
  MSISDN: string;
  FirstName?: string;
  MiddleName?: string;
  LastName?: string;
  [k: string]: unknown;
}

// Safaricom sends MSISDN as "254712345678". Normalise to bare digits,
// dropping any leading "+", "0" handled, short forms handled.
function normalizeMsisdn(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('254')) return digits;
  if (digits.startsWith('0')) return '254' + digits.slice(1);
  if (digits.length === 9) return '254' + digits;
  return digits;
}

export async function handleDarajaC2B(
  payload: DarajaC2BPayload,
  provider: string = 'MPESA'
): Promise<IngestResult> {
  if (!payload.TransID || typeof payload.TransID !== 'string') {
    throw new Error('daraja: TransID required');
  }
  if (!payload.TransAmount || typeof payload.TransAmount !== 'string') {
    throw new Error('daraja: TransAmount required');
  }
  if (!payload.BusinessShortCode || typeof payload.BusinessShortCode !== 'string') {
    throw new Error('daraja: BusinessShortCode required');
  }

  const amountNum = Number(payload.TransAmount);
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    throw new Error(`daraja: TransAmount "${payload.TransAmount}" is not a positive number`);
  }
  if (!Number.isInteger(amountNum)) {
    throw new Error(`daraja: TransAmount "${payload.TransAmount}" is not a whole KES integer`);
  }

  const s = await pool.query(
    'SELECT school_id FROM schools WHERE paybill_shortcode = $1',
    [payload.BusinessShortCode]
  );
  if (s.rows.length === 0) {
    throw new Error(`daraja: no school registered for Paybill ${payload.BusinessShortCode}`);
  }
  const schoolId = s.rows[0].school_id;

  // C2B callbacks do not carry an event id; the M-Pesa receipt (TransID) is
  // stable across retries and doubles as the external event id.
  const externalEventId = `daraja-c2b-${payload.TransID}`;

  return ingestPaymentEvent({
    provider,
    externalEventId,
    businessShortCode: payload.BusinessShortCode,
    externalRef: payload.TransID,
    amountMinor: amountNum,
    schoolId,
    payerPhone: payload.MSISDN ? normalizeMsisdn(payload.MSISDN) : null,
    accountReference: payload.BillRefNumber ?? null,
    rawPayload: payload as Record<string, unknown>,
  });
}