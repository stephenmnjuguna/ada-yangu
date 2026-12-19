import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { handleDarajaC2B } from '../../src/webhooks/daraja';

async function truncateAll() {
  await pool.query(`TRUNCATE statement_tokens, payment_allocations, ledger_entries,
    incoming_payments, provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, sessions, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

function darajaPayload(overrides: Partial<{
  TransID: string;
  TransAmount: string;
  BusinessShortCode: string;
  BillRefNumber: string;
  MSISDN: string;
}> = {}) {
  return {
    TransactionType: 'Pay Bill',
    TransID: overrides.TransID ?? 'QK84M29L1P',
    TransTime: '20261217153000',
    TransAmount: overrides.TransAmount ?? '50.00',
    BusinessShortCode: overrides.BusinessShortCode ?? '123456',
    BillRefNumber: overrides.BillRefNumber ?? 'ADM001',
    InvoiceNumber: '',
    OrgAccountBalance: '10000.00',
    ThirdPartyTransID: '',
    MSISDN: overrides.MSISDN ?? '254700000111',
    FirstName: 'JOHN',
  };
}

describe('handleDarajaC2B', () => {
  beforeEach(async () => { await truncateAll(); });

  it('happy path: Daraja payload ingested into incoming_payments', async () => {
    const { schoolId } = await seedBasicOrg();
    const res = await handleDarajaC2B(darajaPayload());
    expect(res.wasDuplicate).toBe(false);
    expect(res.providerEventWasDuplicate).toBe(false);

    const p = await pool.query(
      `SELECT amount_minor, external_ref, account_reference, payer_phone, school_id
       FROM incoming_payments WHERE payment_id = $1`,
      [res.paymentId]
    );
    expect(Number(p.rows[0].amount_minor)).toBe(50);
    expect(p.rows[0].external_ref).toBe('QK84M29L1P');
    expect(p.rows[0].account_reference).toBe('ADM001');
    expect(p.rows[0].payer_phone).toBe('254700000111');
    expect(Number(p.rows[0].school_id)).toBe(Number(schoolId));
  });

  it('idempotent: same TransID twice -> second is duplicate', async () => {
    await seedBasicOrg();
    const first = await handleDarajaC2B(darajaPayload());
    const second = await handleDarajaC2B(darajaPayload());
    expect(first.wasDuplicate).toBe(false);
    expect(second.wasDuplicate).toBe(true);
    expect(second.paymentId).toBe(first.paymentId);
    const c = await pool.query('SELECT COUNT(*) FROM incoming_payments');
    expect(Number(c.rows[0].count)).toBe(1);
  });

  it('non-integer TransAmount rejected (no silent rounding)', async () => {
    await seedBasicOrg();
    await expect(
      handleDarajaC2B(darajaPayload({ TransAmount: '50.50' }))
    ).rejects.toThrow(/whole KES integer/);
  });

  it('zero or negative TransAmount rejected', async () => {
    await seedBasicOrg();
    await expect(
      handleDarajaC2B(darajaPayload({ TransAmount: '0.00' }))
    ).rejects.toThrow(/positive number/);
    await expect(
      handleDarajaC2B(darajaPayload({ TransAmount: '-50.00' }))
    ).rejects.toThrow(/positive number/);
  });

  it('unknown Paybill shortcode rejected', async () => {
    await seedBasicOrg();
    await expect(
      handleDarajaC2B(darajaPayload({ BusinessShortCode: '999999' }))
    ).rejects.toThrow(/no school registered/);
  });

  it('MSISDN "0712345678" normalised to "254712345678"', async () => {
    await seedBasicOrg();
    const res = await handleDarajaC2B(darajaPayload({ MSISDN: '0712345678' }));
    const p = await pool.query(
      'SELECT payer_phone FROM incoming_payments WHERE payment_id = $1',
      [res.paymentId]
    );
    expect(p.rows[0].payer_phone).toBe('254712345678');
  });

  it('same TransID with different payload is rejected (inconsistent replay)', async () => {
    await seedBasicOrg();
    await handleDarajaC2B(darajaPayload({ TransID: 'RETRY-1' }));
    const changed = { ...darajaPayload({ TransID: 'RETRY-1' }), TransTime: '20261217160000' };
    await expect(handleDarajaC2B(changed)).rejects.toThrow(/inconsistent payload/);
  });

  it('two different TransIDs both ingest, two payment rows', async () => {
    await seedBasicOrg();
    const a = await handleDarajaC2B(darajaPayload({ TransID: 'REF-A', TransAmount: '50.00' }));
    const b = await handleDarajaC2B(darajaPayload({ TransID: 'REF-B', TransAmount: '20.00' }));
    expect(a.wasDuplicate).toBe(false);
    expect(b.wasDuplicate).toBe(false);
    const c = await pool.query('SELECT COUNT(*) FROM incoming_payments');
    expect(Number(c.rows[0].count)).toBe(2);
  });
});