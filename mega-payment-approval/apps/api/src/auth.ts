import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { one, query } from './db.js';
import { checkPin, hashSecret, loginFailed, loginOk, loginThrottled, verifySecret } from './security.js';
import { config } from './config.js';

export type Role = 'requester' | 'approver' | 'branch_director' | 'accountant' | 'chief_accountant' | 'finance_director' | 'ceo';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  isAdmin: boolean;
  hasPin: boolean;
  mustChangePw: boolean;
  lang: 'en' | 'vi';
  position: { id: number; name: string; name_vi: string | null } | null;
  department: { id: number; name: string; name_vi: string | null } | null;
  homeCompanyId: number | null;
  companies: { id: number; code: string; name: string; name_vi: string | null; roles: Role[] }[];
}

declare module 'fastify' {
  interface FastifyRequest {
    me?: AuthUser;
  }
}

export async function loadUser(id: number): Promise<AuthUser | null> {
  const u = await one<any>(
    `SELECT u.*, p.name AS position_name, p.name_vi AS position_name_vi, d.name AS department_name, d.name_vi AS department_name_vi
       FROM users u
       LEFT JOIN positions p ON p.id=u.position_id
       LEFT JOIN departments d ON d.id=u.department_id
      WHERE u.id=$1 AND u.active`,
    [id],
  );
  if (!u) return null;
  const rows = await query<any>(
    `SELECT c.id, c.code, c.name, c.name_vi,
            COALESCE(array_agg(uc.role) FILTER (WHERE uc.role IS NOT NULL), '{}') AS roles
       FROM companies c
       LEFT JOIN user_companies uc ON uc.company_id=c.id AND uc.user_id=$1
      WHERE c.active AND ($2::boolean OR uc.user_id IS NOT NULL)
      GROUP BY c.id ORDER BY c.id`,
    [id, u.is_admin],
  );
  return {
    id: u.id,
    email: u.email,
    fullName: u.full_name,
    isAdmin: u.is_admin,
    hasPin: !!u.pin_hash,
    mustChangePw: !!u.must_change_pw,
    lang: u.lang === 'vi' ? 'vi' : 'en',
    position: u.position_id ? { id: u.position_id, name: u.position_name, name_vi: u.position_name_vi } : null,
    department: u.department_id ? { id: u.department_id, name: u.department_name, name_vi: u.department_name_vi } : null,
    homeCompanyId: u.home_company_id,
    companies: rows.map((r) => ({ id: r.id, code: r.code, name: r.name, name_vi: r.name_vi, roles: r.roles })),
  };
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  try {
    const payload = await req.jwtVerify<{ sub: number }>({ onlyCookie: true });
    const user = await loadUser(payload.sub);
    if (!user) return reply.code(401).send({ error: 'Invalid session' });
    req.me = user;
  } catch {
    return reply.code(401).send({ error: 'Not signed in' });
  }
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  await requireAuth(req, reply);
  if (reply.sent) return;
  if (!req.me!.isAdmin) return reply.code(403).send({ error: 'Admin access required' });
}

export function rolesIn(user: AuthUser, companyId: number): Role[] {
  return user.companies.find((c) => c.id === companyId)?.roles ?? [];
}
export function canSeeCompany(user: AuthUser, companyId: number) {
  return user.isAdmin || user.companies.some((c) => c.id === companyId);
}
/** Vai trò được xem toàn bộ phiếu của công ty */
export function isCompanyViewer(user: AuthUser, companyId: number) {
  if (user.isAdmin) return true;
  return rolesIn(user, companyId).some((r) =>
    ['finance_director', 'ceo', 'accountant', 'chief_accountant', 'branch_director'].includes(r),
  );
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', { config: { rateLimit: { max: config.loginRateLimit, timeWindow: '1 minute' } } }, async (req, reply) => {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'Invalid email or password format' });
    const email = body.data.email.toLowerCase();
    const key = `${req.ip}|${email}`;
    if (loginThrottled(key)) {
      return reply.code(429).send({ error: 'Too many failed sign-in attempts. Please try again in 15 minutes.' });
    }
    const row = await one<any>('SELECT id, password_hash, active FROM users WHERE email=$1', [email]);
    const ok = !!row?.active && (await verifySecret(body.data.password, row.password_hash));
    if (!ok) {
      loginFailed(key);
      return reply.code(401).send({ error: 'Incorrect email or password' });
    }
    loginOk(key);
    const token = await reply.jwtSign({ sub: row.id }, { expiresIn: '12h' });
    reply.setCookie('token', token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.secureCookies,
      maxAge: 12 * 3600,
    });
    await query('INSERT INTO audit_logs(user_id, action, ip) VALUES ($1,$2,$3)', [row.id, 'login', req.ip]);
    return loadUser(row.id);
  });

  app.post('/api/auth/logout', async (_req, reply) => {
    reply.clearCookie('token', { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', { preHandler: requireAuth }, async (req) => req.me);

  app.post('/api/me/password', { preHandler: requireAuth }, async (req, reply) => {
    const b = z
      .object({ current: z.string(), next: z.string().min(8, 'Password must be at least 8 characters') })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: b.error.issues[0].message });
    const row = await one<any>('SELECT password_hash FROM users WHERE id=$1', [req.me!.id]);
    if (!(await verifySecret(b.data.current, row.password_hash))) {
      return reply.code(400).send({ error: 'Current password is incorrect' });
    }
    await query('UPDATE users SET password_hash=$2, must_change_pw=FALSE WHERE id=$1', [
      req.me!.id,
      await hashSecret(b.data.next),
    ]);
    return { ok: true };
  });

  // Đặt / đổi mã PIN duyệt (yêu cầu nhập lại mật khẩu)
  app.post('/api/me/pin', { preHandler: requireAuth }, async (req, reply) => {
    const b = z
      .object({ password: z.string(), pin: z.string().regex(/^\d{6}$/, 'PIN must be exactly 6 digits') })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: b.error.issues[0].message });
    const row = await one<any>('SELECT password_hash FROM users WHERE id=$1', [req.me!.id]);
    if (!(await verifySecret(b.data.password, row.password_hash))) {
      return reply.code(400).send({ error: 'Incorrect password' });
    }
    await query('UPDATE users SET pin_hash=$2, pin_failed=0, pin_locked_until=NULL WHERE id=$1', [
      req.me!.id,
      await hashSecret(b.data.pin),
    ]);
    await query('INSERT INTO audit_logs(user_id, action, ip) VALUES ($1,$2,$3)', [req.me!.id, 'pin_set', req.ip]);
    return { ok: true };
  });

  app.post('/api/auth/verify-pin', { preHandler: requireAuth, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = z.object({ pin: z.string().regex(/^\d{6}$/) }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'PIN must be exactly 6 digits' });
    const r = await checkPin(req.me!.id, b.data.pin);
    if (r.ok) return { ok: true };
    const msg =
      r.reason === 'no_pin'
        ? 'You have not set up a PIN yet'
        : r.reason === 'locked'
          ? 'PIN is temporarily locked after too many wrong attempts'
          : `Incorrect PIN (${r.remaining} attempts left)`;
    return reply.code(403).send({ error: msg, reason: r.reason });
  });
}
