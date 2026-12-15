import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { ingestPaymentEvent } from '../../src/webhooks/ingest';
import { listQueue } from '../../src/review/classify';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

const basePayload = (ref: string, eventId: string) => ({
  TransactionType: 'Pay Bill',
  TransID: ref,
  TransTime: '20261215120000',
  TransAmount: '500.00',
  BusinessShortCode: '123456',
  BillRefNumber: 'ADM001',
  MSISDN: '254700000111',
  CallbackID: eventId,
});

describe('ingestPaymentEvent', () => {
  beforeEach(async () => { await truncateAll(); });

  it('happy path: new event + new payment', async () => {
    const { schoolId } = await seedBasicOrg();
    const r = await ingestPaymentEvent({
      schoolId,
      externalEventId: 'EVT-HAPPY-1',
      businessShortCode: '123456',
      externalRef: 'MPESA-REF-1',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: basePayload('MPESA-REF-1', 'EVT-HAPPY-1'),
    });
    expect(r.wasDuplicate).toBe(false);
    expect(r.providerEventWasDuplicate).toBe(false);
    expect(r.eventId).toBeTruthy();
    expect(r.paymentId).toBeTruthy();

    const ev = await pool.query('SELECT COUNT(*) FROM provider_events');
    expect(Number(ev.rows[0].count)).toBe(1);
    const pay = await pool.query('SELECT COUNT(*) FROM incoming_payments');
    expect(Number(pay.rows[0].count)).toBe(1);
  });

  it('full flow: ingest -> listQueue classifies GREEN', async () => {
    const { schoolId, studentAId } = await seedBasicOrg();
    await ingestPaymentEvent({
      schoolId,
      externalEventId: 'EVT-FLOW-1',
      businessShortCode: '123456',
      externalRef: 'MPESA-FLOW-1',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: basePayload('MPESA-FLOW-1', 'EVT-FLOW-1'),
    });

    const q = await listQueue(schoolId);
    expect(q.counts.green).toBe(1);
    expect(q.items[0].suggestedStudentIds).toEqual([String(studentAId)]);
  });

  it('duplicate callback (same event id, same external_ref): both flags true, same IDs', async () => {
    const { schoolId } = await seedBasicOrg();
    const first = await ingestPaymentEvent({
      schoolId,
      externalEventId: 'EVT-DUP-1',
      businessShortCode: '123456',
      externalRef: 'MPESA-DUP-1',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: basePayload('MPESA-DUP-1', 'EVT-DUP-1'),
    });
    const second = await ingestPaymentEvent({
      schoolId,
      externalEventId: 'EVT-DUP-1',
      businessShortCode: '123456',
      externalRef: 'MPESA-DUP-1',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: basePayload('MPESA-DUP-1', 'EVT-DUP-1'),
    });
    expect(second.wasDuplicate).toBe(true);
    expect(second.providerEventWasDuplicate).toBe(true);
    expect(second.eventId).toBe(first.eventId);
    expect(second.paymentId).toBe(first.paymentId);

    const ev = await pool.query('SELECT COUNT(*) FROM provider_events');
    expect(Number(ev.rows[0].count)).toBe(1);
    const pay = await pool.query('SELECT COUNT(*) FROM incoming_payments');
    expect(Number(pay.rows[0].count)).toBe(1);
  });

  it('new event id, same external_ref: event new, payment duplicate', async () => {
    const { schoolId } = await seedBasicOrg();
    const first = await ingestPaymentEvent({
      schoolId,
      externalEventId: 'EVT-A',
      businessShortCode: '123456',
      externalRef: 'MPESA-SHARED-REF',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: basePayload('MPESA-SHARED-REF', 'EVT-A'),
    });
    const second = await ingestPaymentEvent({
      schoolId,
      externalEventId: 'EVT-B',
      businessShortCode: '123456',
      externalRef: 'MPESA-SHARED-REF',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: basePayload('MPESA-SHARED-REF', 'EVT-B'),
    });
    expect(second.providerEventWasDuplicate).toBe(false);
    expect(second.wasDuplicate).toBe(true);
    expect(second.paymentId).toBe(first.paymentId);
    expect(second.eventId).not.toBe(first.eventId);

    const ev = await pool.query('SELECT COUNT(*) FROM provider_events');
    expect(Number(ev.rows[0].count)).toBe(2);
    const pay = await pool.query('SELECT COUNT(*) FROM incoming_payments');
    expect(Number(pay.rows[0].count)).toBe(1);
  });

  it('concurrent duplicate callbacks (20x same event+ref): exactly one new, 19 dup', async () => {
    const { schoolId } = await seedBasicOrg();
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        ingestPaymentEvent({
          schoolId,
          externalEventId: 'EVT-CONC-1',
          businessShortCode: '123456',
          externalRef: 'MPESA-CONC-1',
          amountMinor: 500,
          payerPhone: '254700000111',
          accountReference: 'ADM001',
          rawPayload: basePayload('MPESA-CONC-1', 'EVT-CONC-1'),
        }).catch((e: Error) => ({ error: e.message }))
      )
    );

    const ok = results.filter((r) => 'wasDuplicate' in r && r.wasDuplicate === false);
    const dup = results.filter((r) => 'wasDuplicate' in r && r.wasDuplicate === true);
    expect(ok.length).toBe(1);
    expect(dup.length).toBe(19);

    const ev = await pool.query('SELECT COUNT(*) FROM provider_events');
    expect(Number(ev.rows[0].count)).toBe(1);
    const pay = await pool.query('SELECT COUNT(*) FROM incoming_payments');
    expect(Number(pay.rows[0].count)).toBe(1);
  });

  it('duplicate event with inconsistent payload throws', async () => {
    const { schoolId } = await seedBasicOrg();
    await ingestPaymentEvent({
      schoolId,
      externalEventId: 'EVT-INCONSISTENT',
      businessShortCode: '123456',
      externalRef: 'MPESA-INC-1',
      amountMinor: 500,
      payerPhone: '254700000111',
      accountReference: 'ADM001',
      rawPayload: { ...basePayload('MPESA-INC-1', 'EVT-INCONSISTENT'), Extra: 'A' },
    });
    await expect(
      ingestPaymentEvent({
        schoolId,
        externalEventId: 'EVT-INCONSISTENT',
        businessShortCode: '123456',
        externalRef: 'MPESA-INC-2',
        amountMinor: 500,
        payerPhone: '254700000111',
        accountReference: 'ADM001',
        rawPayload: { ...basePayload('MPESA-INC-2', 'EVT-INCONSISTENT'), Extra: 'B' },
      })
    ).rejects.toThrow(/inconsistent payload/);
  });

  it('validation: empty refs and non-positive amount throw', async () => {
    const { schoolId } = await seedBasicOrg();
    await expect(
      ingestPaymentEvent({
        schoolId, externalEventId: '', businessShortCode: '123456',
        externalRef: 'R', amountMinor: 500, payerPhone: null, accountReference: null,
        rawPayload: {},
      })
    ).rejects.toThrow(/externalEventId/);

    await expect(
      ingestPaymentEvent({
        schoolId, externalEventId: 'E', businessShortCode: '123456',
        externalRef: '', amountMinor: 500, payerPhone: null, accountReference: null,
        rawPayload: {},
      })
    ).rejects.toThrow(/externalRef/);

    await expect(
      ingestPaymentEvent({
        schoolId, externalEventId: 'E', businessShortCode: '123456',
        externalRef: 'R', amountMinor: 0, payerPhone: null, accountReference: null,
        rawPayload: {},
      })
    ).rejects.toThrow(/amountMinor/);
  });
});