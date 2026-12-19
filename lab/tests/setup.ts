import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Pool } from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default async function setup() {
  const pool = new Pool();

  // Clean slate: drop all tables from previous runs (reverse dependency order)
  await pool.query(`
    DROP TABLE IF EXISTS
      entries,
      sms_outbox,
      statement_tokens,
      payment_allocations, ledger_entries, incoming_payments, provider_events,
      fee_adjustments, fee_bills, fee_structures,
      student_guardians, guardians, students, sessions, users, grade_levels, academic_terms, schools
    CASCADE
  `);

  // Run migrations 001 through 006 in order
  for (const file of [
    '001_org.sql',
    '002_billing.sql',
    '003_ledger.sql',
    '004_constraints.sql',
    '005_sessions.sql',
    '006_statement_tokens.sql',
    '007_sms_outbox.sql',
  ]) {
    const sql = readFileSync(join(__dirname, '..', '..', 'db', 'migrations', file), 'utf8');
    await pool.query(sql);
  }

  await pool.end();
}