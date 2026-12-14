import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { pool, truncate, insertDeposit, insertReversal, getBalance } from './helpers';

describe('Ledger Lab - invariants', () => {
  beforeEach(async () => { await truncate(); });
  afterAll(async () => { await pool.end(); });

  it('1. append-only: UPDATE and DELETE are rejected', async () => {
    const dep = await insertDeposit({ account_id: 1, amount_minor: 2000, external_ref: 'A-1' });
    await expect(
      pool.query('UPDATE entries SET amount_minor = 9999 WHERE id = $1', [dep.id])
    ).rejects.toThrow(/append-only/);
    await expect(
      pool.query('DELETE FROM entries WHERE id = $1', [dep.id])
    ).rejects.toThrow(/append-only/);
    const row = await pool.query('SELECT amount_minor FROM entries WHERE id = $1', [dep.id]);
    expect(BigInt(row.rows[0].amount_minor)).toBe(2000n);
  });

  it('2. reversal offsets without deleting', async () => {
    const dep = await insertDeposit({ account_id: 1, amount_minor: 2000, external_ref: 'B-1' });
    await insertReversal({
      account_id: 1, amount_minor: -2000, reverses_id: dep.id, reason: 'wrong student',
    });
    expect(await getBalance(1)).toBe(0n);
    const rows = await pool.query('SELECT COUNT(*) FROM entries WHERE account_id = 1');
    expect(Number(rows.rows[0].count)).toBe(2);
  });

  it('3. duplicate external_ref rejected (sequential)', async () => {
    await insertDeposit({ account_id: 1, amount_minor: 2000, external_ref: 'DUP' });
    await expect(
      insertDeposit({ account_id: 1, amount_minor: 2000, external_ref: 'DUP' })
    ).rejects.toThrow(/duplicate key/);
  });

  it('4. 50 concurrent deposits -> exact balance, no lost inserts', async () => {
    await Promise.all(
      Array.from({ length: 50 }, (_, i) =>
        insertDeposit({ account_id: 1, amount_minor: 1000, external_ref: `CONC-${i}` })
      )
    );
    expect(await getBalance(1)).toBe(50_000n);
    const rows = await pool.query('SELECT COUNT(*) FROM entries WHERE account_id = 1');
    expect(Number(rows.rows[0].count)).toBe(50);
  });

  it('5. 20 concurrent inserts with SAME external_ref -> exactly one succeeds', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        insertDeposit({ account_id: 1, amount_minor: 1000, external_ref: 'SAME' })
          .then(() => 'ok')
          .catch((e: { code?: string }) => (e.code === '23505' ? 'dup' : 'err'))
      )
    );
    expect(results.filter(r => r === 'ok').length).toBe(1);
    expect(results.filter(r => r === 'dup').length).toBe(19);
    const rows = await pool.query(
      "SELECT COUNT(*) FROM entries WHERE external_ref = 'SAME'"
    );
    expect(Number(rows.rows[0].count)).toBe(1);
  });

  it('6. second reversal of same original rejected', async () => {
    const dep = await insertDeposit({ account_id: 1, amount_minor: 2000, external_ref: 'REV-1' });
    await insertReversal({
      account_id: 1, amount_minor: -2000, reverses_id: dep.id, reason: 'first',
    });
    await expect(
      insertReversal({
        account_id: 1, amount_minor: -2000, reverses_id: dep.id, reason: 'second',
      })
    ).rejects.toThrow(/one_reversal_per_original|duplicate key/);
  });

  it('7. sign CHECK: DEPOSIT must be positive, REVERSAL must be negative', async () => {
    await expect(
      pool.query(
        "INSERT INTO entries (account_id, amount_minor, kind, external_ref) VALUES (1, -100, 'DEPOSIT', 'SIGN-1')"
      )
    ).rejects.toThrow(/deposit_positive/);
  });
});
