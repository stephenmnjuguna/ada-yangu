import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import {
  enqueueSms,
  processOutboxLogOnly,
  listOutbox,
} from '../../src/notify/outbox';
import {
  smsPaymentReceived,
  smsPaymentConfirmed,
  smsSilenceNudge,
} from '../../src/notify/templates';

async function truncateAll() {
  await pool.query(`TRUNCATE sms_outbox, statement_tokens, payment_allocations,
    ledger_entries, incoming_payments, provider_events, fee_adjustments, fee_bills,
    fee_structures, student_guardians, guardians, students, sessions, users,
    grade_levels, academic_terms, schools RESTART IDENTITY CASCADE`);
}

describe('sms outbox', () => {
  beforeEach(async () => { await truncateAll(); });

  it('enqueue + process: marks SENT with a provider_message_id', async () => {
    await enqueueSms({
      phone: '254700000111',
      body: 'Test message',
      templateName: 'test',
    });
    const res = await processOutboxLogOnly();
    expect(res.processed).toBe(1);
    expect(res.sent).toBe(1);
    expect(res.failed).toBe(0);

    const rows = await listOutbox('SENT');
    expect(rows.length).toBe(1);
    expect(rows[0].attempts).toBe(1);
    const raw = await pool.query(
      'SELECT provider_message_id, sent_at FROM sms_outbox'
    );
    expect(raw.rows[0].provider_message_id).toMatch(/^log-/);
    expect(raw.rows[0].sent_at).not.toBeNull();
  });

  it('enqueue rejects empty body', async () => {
    await expect(
      enqueueSms({ phone: '254700000111', body: '', templateName: 'x' })
    ).rejects.toThrow(/body is required/);
  });

  it('enqueue rejects body over 160 chars', async () => {
    await expect(
      enqueueSms({
        phone: '254700000111',
        body: 'x'.repeat(161),
        templateName: 'x',
      })
    ).rejects.toThrow(/too long/);
  });

  it('enqueue rejects short phone', async () => {
    await expect(
      enqueueSms({ phone: '123', body: 'ok', templateName: 'x' })
    ).rejects.toThrow(/phone number too short/);
  });

  it('process skips already-SENT rows', async () => {
    await enqueueSms({ phone: '254700000111', body: 'one', templateName: 't' });
    await processOutboxLogOnly();
    const second = await processOutboxLogOnly();
    expect(second.processed).toBe(0);
  });
});

describe('sms templates', () => {
  it('payment received template fits 160 chars and mentions KES + ref', () => {
    const sms = smsPaymentReceived({
      schoolName: 'Kwa Njenga Primary',
      amountMinor: 50,
      mpesaRef: 'QK84M29L1P',
    });
    expect(sms.length).toBeLessThanOrEqual(160);
    expect(sms).toContain('KES 50');
    expect(sms).toContain('QK84M29L1P');
  });

  it('payment confirmed template includes balance with comma separator', () => {
    const sms = smsPaymentConfirmed({
      schoolName: 'Kwa Njenga Primary',
      studentName: 'Wanjiku',
      amountMinor: 500,
      balanceMinor: 1500,
      mpesaRef: 'QK84M29L1P',
    });
    expect(sms.length).toBeLessThanOrEqual(160);
    expect(sms).toContain('KES 500');
    expect(sms).toContain('KES 1,500');
    expect(sms).toContain('Wanjiku');
  });

  it('no template uses internal jargon', () => {
    const a = smsPaymentReceived({ schoolName: 'X', amountMinor: 50 });
    const b = smsPaymentConfirmed({
      schoolName: 'X', amountMinor: 50, balanceMinor: 100,
    });
    const c = smsSilenceNudge({
      schoolName: 'X', amountMinor: 0, balanceMinor: 100,
    });
    const all = `${a} ${b} ${c}`.toLowerCase();
    expect(all).not.toContain('ledger');
    expect(all).not.toContain('idempotency');
    expect(all).not.toContain('append-only');
    expect(all).not.toContain('subledger');
    expect(all).not.toContain('allocation');
  });

  it('KES amounts get comma separators (1,234,567)', () => {
    const sms = smsPaymentConfirmed({
      schoolName: 'X',
      amountMinor: 1500,
      balanceMinor: 1234567,
    });
    expect(sms).toContain('KES 1,500');
    expect(sms).toContain('KES 1,234,567');
  });
});