import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, query } from './db';
import { E, httpError, zodMessage } from './errors';
import { hashPassword, loginBlocked, loginFailed, loginOk, verifyPassword } from './security';
import { endSession, requireUser, startSession } from './session';

const email = z.string().trim().toLowerCase().pipe(z.email('Email không hợp lệ'));
const RegisterBody = z.object({
  email,
  name: z.string().trim().min(1, 'Nhập tên của bạn').max(60),
  password: z.string().min(8, 'Mật khẩu cần ít nhất 8 ký tự').max(200),
});
const LoginBody = z.object({ email, password: z.string().min(1, 'Nhập mật khẩu').max(200) });

export function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const r = schema.safeParse(data);
  if (!r.success) throw E.invalid(zodMessage(r.error));
  return r.data;
}

export async function meOf(userId: number) {
  const user = await one('SELECT id, email, name FROM users WHERE id=$1', [userId]);
  const families = await query(
    `SELECT f.id, f.name, m.role, m.nickname, m.color FROM family_members m JOIN families f ON f.id=m.family_id
      WHERE m.user_id=$1 ORDER BY m.joined_at`,
    [userId],
  );
  return { user, families };
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/register', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = parse(RegisterBody, req.body);
    if (await one('SELECT 1 FROM users WHERE lower(email)=$1', [b.email])) throw httpError(409, 'email_taken', 'Email này đã có tài khoản, hãy đăng nhập');
    const u = await one<{ id: number }>('INSERT INTO users(email, name, password_hash) VALUES ($1,$2,$3) RETURNING id', [b.email, b.name, await hashPassword(b.password)]);
    await query('INSERT INTO user_settings(user_id) VALUES ($1)', [u!.id]);
    await startSession(reply, u!.id);
    return meOf(u!.id);
  });

  app.post('/api/auth/login', { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = parse(LoginBody, req.body);
    if (loginBlocked(b.email)) throw httpError(429, 'too_many_attempts', 'Bạn đã nhập sai quá nhiều lần, hãy thử lại sau 15 phút');
    const u = await one<{ id: number; password_hash: string }>('SELECT id, password_hash FROM users WHERE lower(email)=$1', [b.email]);
    if (!u || !(await verifyPassword(b.password, u.password_hash))) {
      loginFailed(b.email);
      throw httpError(401, 'bad_credentials', 'Email hoặc mật khẩu không đúng');
    }
    loginOk(b.email);
    await startSession(reply, u.id);
    return meOf(u.id);
  });

  app.post('/api/auth/logout', async (req, reply) => {
    await endSession(req, reply);
    return { ok: true };
  });

  app.get('/api/me', { preHandler: requireUser }, async (req) => meOf(req.user!.id));
}
