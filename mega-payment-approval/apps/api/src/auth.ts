import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { one, query } from './db.js';
import { checkPin, hashSecret, loginFailed, loginOk, loginThrottled, verifySecret } from './security.js';
import { config } from './config.js';

export type Role = 'requester' | 'approver' | 'accountant' | 'chief_accountant' | 'finance_director' | 'ceo';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  isAdmin: boolean;
  hasPin: boolean;
  position: { id: number; name: string } | null;
  department: { id: number; name: string } | null;
  homeCompanyId: number | null;
  companies: { id: number; code: string; name: string; roles: Role[] }[];
}

declare module 'fastify' {
  interface FastifyRequest {
    me?: AuthUser;
  }
}

export async function loadUser(id: number): Promise<AuthUser | null> {
  const u = await one<any>(
    `SELECT u.*, p.name AS position_name, d.name AS department_name
       FROM users u
       LEFT JOIN positions p ON p.id=u.position_id
       LEFT JOIN departments d ON d.id=u.department_id
      WHERE u.id=$1 AND u.active`,
    [id],
  );
  if (!u) return null;
  const rows = await query<any>(
    `SELECT c.id, c.code, c.name,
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
    position: u.position_id ? { id: u.position_id, name: u.position_name } : null,
    department: u.department_id ? { id: u.department_id, name: u.department_name } : null,
    homeCompanyId: u.home_company_id,
    companies: rows.map((r) => ({ id: r.id, code: r.code, name: r.name, roles: r.roles })),
  };
}

export async function requireAuth(req: FastifyRequest, reply: FastifyReply) {
  try {
    const payload = await req.jwtVerify<{ sub: number }>({ onlyCookie: true });
    const user = await loadUser(payload.sub);
    if (!user) return reply.code(401).send({ error: 'Phiên đăng nhập không hợp lệ' });
    req.me = user;
  } catch {
    return reply.code(401).send({ error: 'Chưa đăng nhập' });
  }
}

export async function requireAdmin(req: FastifyRequest, reply: FastifyReply) {
  await requireAuth(req, reply);
  if (reply.sent) return;
  if (!req.me!.isAdmin) return reply.code(403).send({ error: 'Chỉ Admin được thực hiện' });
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
    ['finance_director', 'ceo', 'accountant', 'chief_accountant'].includes(r),
  );
}

export async function authRoutes(app: FastifyInstance) {
  app.post('/api/auth/login', async (req, reply) => {
    const body = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: 'Email hoặc mật khẩu không hợp lệ' });
    const email = body.data.email.toLowerCase();
    const key = `${req.ip}|${email}`;
    if (loginThrottled(key)) {
      return reply.code(429).send({ error: 'Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.' });
    }
    const row = await one<any>('SELECT id, password_hash, active FROM users WHERE email=$1', [email]);
    const ok = !!row?.active && (await verifySecret(body.data.password, row.password_hash));
    if (!ok) {
      loginFailed(key);
      return reply.code(401).send({ error: 'Email hoặc mật khẩu không đúng' });
    }
    loginOk(key);
    const token = await reply.jwtSign({ sub: row.id }, { expiresIn: '12h' });
    reply.setCookie('token', token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.isProd,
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
      .object({ current: z.string(), next: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự') })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: b.error.issues[0].message });
    const row = await one<any>('SELECT password_hash FROM users WHERE id=$1', [req.me!.id]);
    if (!(await verifySecret(b.data.current, row.password_hash))) {
      return reply.code(400).send({ error: 'Mật khẩu hiện tại không đúng' });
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
      .object({ password: z.string(), pin: z.string().regex(/^\d{6}$/, 'PIN gồm đúng 6 chữ số') })
      .safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: b.error.issues[0].message });
    const row = await one<any>('SELECT password_hash FROM users WHERE id=$1', [req.me!.id]);
    if (!(await verifySecret(b.data.password, row.password_hash))) {
      return reply.code(400).send({ error: 'Mật khẩu không đúng' });
    }
    await query('UPDATE users SET pin_hash=$2, pin_failed=0, pin_locked_until=NULL WHERE id=$1', [
      req.me!.id,
      await hashSecret(b.data.pin),
    ]);
    await query('INSERT INTO audit_logs(user_id, action, ip) VALUES ($1,$2,$3)', [req.me!.id, 'pin_set', req.ip]);
    return { ok: true };
  });

  app.post('/api/auth/verify-pin', { preHandler: requireAuth }, async (req, reply) => {
    const b = z.object({ pin: z.string().regex(/^\d{6}$/) }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'PIN gồm đúng 6 chữ số' });
    const r = await checkPin(req.me!.id, b.data.pin);
    if (r.ok) return { ok: true };
    const msg =
      r.reason === 'no_pin'
        ? 'Bạn chưa thiết lập mã PIN'
        : r.reason === 'locked'
          ? 'PIN bị khoá tạm thời do nhập sai nhiều lần'
          : `PIN không đúng (còn ${r.remaining} lần thử)`;
    return reply.code(403).send({ error: msg, reason: r.reason });
  });
}
