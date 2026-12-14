import { Pool } from 'pg';

export const pool = new Pool();

export async function truncate(): Promise<void> {
  await pool.query('TRUNCATE entries RESTART IDENTITY CASCADE');
}

export async function insertDeposit(d: {
  account_id: number; amount_minor: number; external_ref: string;
}): Promise<{ id: string }> {
  const r = await pool.query(
    `INSERT INTO entries (account_id, amount_minor, kind, external_ref)
     VALUES ($1, $2, 'DEPOSIT', $3) RETURNING id`,
    [d.account_id, d.amount_minor, d.external_ref]
  );
  return r.rows[0];
}

export async function insertReversal(r: {
  account_id: number; amount_minor: number; reverses_id: string; reason: string;
}): Promise<{ id: string }> {
  const res = await pool.query(
    `INSERT INTO entries (account_id, amount_minor, kind, reverses_id, reason)
     VALUES ($1, $2, 'REVERSAL', $3, $4) RETURNING id`,
    [r.account_id, r.amount_minor, r.reverses_id, r.reason]
  );
  return res.rows[0];
}

export async function getBalance(account_id: number): Promise<bigint> {
  const r = await pool.query(
    `SELECT COALESCE(SUM(amount_minor), 0)::bigint AS balance
     FROM entries WHERE account_id = $1`,
    [account_id]
  );
  return BigInt(r.rows[0].balance);
}
