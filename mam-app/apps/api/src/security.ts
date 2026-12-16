import { createHash, randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [algo, salt, key] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !key) return false;
  const got = await scrypt(pw, Buffer.from(salt, 'hex'), 64);
  const exp = Buffer.from(key, 'hex');
  return got.length === exp.length && timingSafeEqual(got, exp);
}
export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// Giới hạn đăng nhập sai theo email (bộ nhớ, đủ cho 1 instance)
const WINDOW = 15 * 60_000;
const MAX_FAILS = 10;
const fails = new Map<string, { n: number; first: number }>();
export function loginBlocked(key: string) {
  const f = fails.get(key);
  if (!f) return false;
  if (Date.now() - f.first > WINDOW) {
    fails.delete(key);
    return false;
  }
  return f.n >= MAX_FAILS;
}
export function loginFailed(key: string) {
  const f = fails.get(key);
  if (!f || Date.now() - f.first > WINDOW) fails.set(key, { n: 1, first: Date.now() });
  else f.n++;
}
export const loginOk = (key: string) => fails.delete(key);
export const resetLoginThrottle = () => fails.clear();
