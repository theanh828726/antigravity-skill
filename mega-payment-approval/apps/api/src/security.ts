import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { one, query } from './db.js';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(secret, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifySecret(secret: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [algo, saltHex, keyHex] = stored.split('$');
  if (algo !== 'scrypt') return false;
  const key = await scrypt(secret, Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(keyHex, 'hex');
  return key.length === expected.length && timingSafeEqual(key, expected);
}

export const PIN_MAX_FAILS = 5;
export const PIN_LOCK_MINUTES = 15;

export type PinResult =
  | { ok: true }
  | { ok: false; reason: 'no_pin' | 'locked' | 'wrong'; remaining?: number; lockedUntil?: string };

/** Xác thực mã PIN duyệt. Dùng cho Duyệt / Từ chối / Duyệt hàng loạt (Phase 2). */
export async function checkPin(userId: number, pin: string): Promise<PinResult> {
  const u = await one<{ pin_hash: string | null; pin_failed: number; pin_locked_until: string | null }>(
    'SELECT pin_hash, pin_failed, pin_locked_until FROM users WHERE id=$1',
    [userId],
  );
  if (!u?.pin_hash) return { ok: false, reason: 'no_pin' };
  if (u.pin_locked_until && new Date(u.pin_locked_until) > new Date()) {
    return { ok: false, reason: 'locked', lockedUntil: u.pin_locked_until };
  }
  if (await verifySecret(pin, u.pin_hash)) {
    await query('UPDATE users SET pin_failed=0, pin_locked_until=NULL WHERE id=$1', [userId]);
    return { ok: true };
  }
  const failed = u.pin_failed + 1;
  if (failed >= PIN_MAX_FAILS) {
    await query(
      `UPDATE users SET pin_failed=0, pin_locked_until = now() + ($2 || ' minutes')::interval WHERE id=$1`,
      [userId, String(PIN_LOCK_MINUTES)],
    );
    return { ok: false, reason: 'locked', lockedUntil: new Date(Date.now() + PIN_LOCK_MINUTES * 60000).toISOString() };
  }
  await query('UPDATE users SET pin_failed=$2 WHERE id=$1', [userId, failed]);
  return { ok: false, reason: 'wrong', remaining: PIN_MAX_FAILS - failed };
}

// Giới hạn đăng nhập sai theo IP+email (in-memory, đủ cho 1 instance)
const attempts = new Map<string, { n: number; first: number }>();
const WINDOW_MS = 15 * 60000;

export function loginThrottled(key: string): boolean {
  const a = attempts.get(key);
  if (!a) return false;
  if (Date.now() - a.first > WINDOW_MS) {
    attempts.clear();
    return false;
  }
  return a.n >= 10;
}
export function loginFailed(key: string) {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first > WINDOW_MS) attempts.set(key, { n: 1, first: Date.now() });
  else a.n++;
}
export function loginOk(key: string) {
  attempts.set(key, { n: 0, first: Date.now() });
}
