import argon2 from 'argon2';

const MIN_LENGTH = 8;

export async function hashPassword(plain: string): Promise<string> {
  if (typeof plain !== 'string') {
    throw new Error('hashPassword: password must be a string');
  }
  if (plain.length < MIN_LENGTH) {
    throw new Error(`hashPassword: password must be at least ${MIN_LENGTH} characters`);
  }
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  if (typeof hash !== 'string' || typeof plain !== 'string') {
    return false;
  }
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}