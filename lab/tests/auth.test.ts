import { describe, it, expect, beforeEach } from 'vitest';
import { pool } from './helpers';
import { seedBasicOrg } from './org-helpers';
import { hashPassword, verifyPassword } from '../../src/auth/password';
import { createUser, authenticateUser } from '../../src/auth/user';

async function truncateAll() {
  await pool.query(`TRUNCATE payment_allocations, ledger_entries, incoming_payments,
    provider_events, fee_adjustments, fee_bills, fee_structures,
    student_guardians, guardians, students, users, grade_levels, academic_terms, schools
    RESTART IDENTITY CASCADE`);
}

describe('password hashing', () => {
  it('hashPassword produces argon2id hash', async () => {
    const h = await hashPassword('secret123');
    expect(h).toMatch(/^\$argon2id\$/);
  });

  it('same password hashed twice produces different hashes (salt)', async () => {
    const h1 = await hashPassword('secret123');
    const h2 = await hashPassword('secret123');
    expect(h1).not.toBe(h2);
  });

  it('verifyPassword true for correct password', async () => {
    const h = await hashPassword('secret123');
    expect(await verifyPassword(h, 'secret123')).toBe(true);
  });

  it('verifyPassword false for wrong password', async () => {
    const h = await hashPassword('secret123');
    expect(await verifyPassword(h, 'wrongpass')).toBe(false);
  });

  it('verifyPassword false for invalid hash (no throw)', async () => {
    expect(await verifyPassword('not-a-hash', 'secret123')).toBe(false);
    expect(await verifyPassword('', 'secret123')).toBe(false);
  });

  it('hashPassword rejects short passwords', async () => {
    await expect(hashPassword('short')).rejects.toThrow(/at least 8/);
    await expect(hashPassword('')).rejects.toThrow(/at least 8/);
  });
});

describe('createUser + authenticateUser', () => {
  beforeEach(async () => { await truncateAll(); });

  it('createUser stores hashed password; authenticateUser succeeds', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane Wanjiku', phone: '254700000555',
      password: 'bursar-pass-2026',
    });
    expect(user.role).toBe('BURSAR');
    expect(user.phone).toBe('254700000555');

    // Password must be hashed in DB, never plaintext
    const check = await pool.query(
      'SELECT password_hash FROM users WHERE user_id = $1', [user.userId]
    );
    expect(check.rows[0].password_hash).toMatch(/^\$argon2id\$/);
    expect(check.rows[0].password_hash).not.toBe('bursar-pass-2026');

    const auth = await authenticateUser(schoolId, '254700000555', 'bursar-pass-2026');
    expect(auth).not.toBeNull();
    expect(auth!.userId).toBe(user.userId);
    expect(auth!.role).toBe('BURSAR');
  });

  it('authenticateUser returns null on wrong password', async () => {
    const { schoolId } = await seedBasicOrg();
    await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555',
      password: 'bursar-pass-2026',
    });
    const auth = await authenticateUser(schoolId, '254700000555', 'wrong-password');
    expect(auth).toBeNull();
  });

  it('authenticateUser returns null when user does not exist', async () => {
    const { schoolId } = await seedBasicOrg();
    const auth = await authenticateUser(schoolId, '254799999999', 'anything');
    expect(auth).toBeNull();
  });

  it('authenticateUser returns null when user is inactive', async () => {
    const { schoolId } = await seedBasicOrg();
    const user = await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555',
      password: 'bursar-pass-2026',
    });
    await pool.query('UPDATE users SET is_active = false WHERE user_id = $1', [user.userId]);
    const auth = await authenticateUser(schoolId, '254700000555', 'bursar-pass-2026');
    expect(auth).toBeNull();
  });

  it('authenticateUser returns null when phone belongs to a different school', async () => {
    const { schoolId } = await seedBasicOrg();
    await createUser({
      schoolId, role: 'BURSAR', name: 'Jane', phone: '254700000555',
      password: 'bursar-pass-2026',
    });
    const auth = await authenticateUser(999999, '254700000555', 'bursar-pass-2026');
    expect(auth).toBeNull();
  });

  it('createUser rejects missing phone or name', async () => {
    const { schoolId } = await seedBasicOrg();
    await expect(
      createUser({ schoolId, role: 'BURSAR', name: '', phone: '254700000555', password: 'pass1234' })
    ).rejects.toThrow(/name is required/);
    await expect(
      createUser({ schoolId, role: 'BURSAR', name: 'Jane', phone: '', password: 'pass1234' })
    ).rejects.toThrow(/phone is required/);
  });
});