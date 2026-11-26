import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { one, query, tx } from './db.js';
import { canSeeCompany, requireAdmin, requireAuth } from './auth.js';
import { randomBytes } from 'node:crypto';
import { hashSecret } from './security.js';

const ROLES = ['requester', 'approver', 'branch_director', 'accountant', 'chief_accountant', 'finance_director', 'ceo'] as const;

interface EntityCfg {
  table: string;
  cols: string[]; // cột cho phép ghi
  json?: string[]; // cột jsonb
  order: string;
}

const ENTITIES: Record<string, EntityCfg> = {
  companies: { table: 'companies', cols: ['code', 'name', 'name_vi', 'address', 'active'], order: 'id' },
  departments: { table: 'departments', cols: ['company_id', 'code', 'name', 'name_vi', 'active'], order: 'company_id, code' },
  positions: { table: 'positions', cols: ['code', 'name', 'name_vi', 'level', 'active'], order: 'level, name' },
  categories: { table: 'expense_categories', cols: ['company_id', 'code', 'name', 'name_vi', 'active'], order: 'code' },
  templates: {
    table: 'form_templates',
    cols: ['company_id', 'code', 'name', 'name_vi', 'description', 'description_vi', 'fields', 'require_attachment', 'active'],
    json: ['fields'],
    order: 'id',
  },
};

function dbError(e: any, reply: FastifyReply) {
  if (e?.code === '23505') return reply.code(409).send({ error: 'This code/value already exists, please choose another' });
  if (e?.code === '23503') return reply.code(409).send({ error: 'This record is in use and cannot be changed this way' });
  throw e;
}

function pick(cfg: EntityCfg, body: any) {
  const cols: string[] = [];
  const vals: any[] = [];
  for (const c of cfg.cols) {
    if (body[c] === undefined) continue;
    cols.push(c);
    vals.push(cfg.json?.includes(c) ? JSON.stringify(body[c]) : body[c] === '' ? null : body[c]);
  }
  return { cols, vals };
}

export async function adminRoutes(app: FastifyInstance) {
  // ---------- Metadata cho form (mọi user đăng nhập) ----------
  app.get('/api/meta', { preHandler: requireAuth }, async (req, reply) => {
    const q = z.object({ companyId: z.coerce.number().int() }).safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: 'Missing companyId' });
    const companyId = q.data.companyId;
    if (!canSeeCompany(req.me!, companyId)) return reply.code(403).send({ error: 'You do not have access to this company' });
    const [departments, categories, templates, accountants] = await Promise.all([
      query('SELECT id, code, name, name_vi FROM departments WHERE company_id=$1 AND active ORDER BY name', [companyId]),
      query(
        'SELECT id, code, name, name_vi FROM expense_categories WHERE active AND (company_id IS NULL OR company_id=$1) ORDER BY code',
        [companyId],
      ),
      query(
        `SELECT id, code, name, name_vi, description, description_vi, fields, require_attachment FROM form_templates
          WHERE active AND (company_id IS NULL OR company_id=$1) ORDER BY id`,
        [companyId],
      ),
      query(
        `SELECT DISTINCT u.id, u.full_name, u.email
           FROM users u JOIN user_companies uc ON uc.user_id=u.id
          WHERE u.active AND uc.company_id=$1 AND uc.role IN ('accountant','chief_accountant')
          ORDER BY u.full_name`,
        [companyId],
      ),
    ]);
    return { departments, categories, templates, accountants };
  });

  // ---------- CRUD danh mục (Admin) ----------
  for (const [name, cfg] of Object.entries(ENTITIES)) {
    app.get(`/api/admin/${name}`, { preHandler: requireAuth }, async (req) => {
      // đọc danh mục: mọi user đăng nhập (giúp dropdown); ghi: chỉ admin
      return query(`SELECT * FROM ${cfg.table} ORDER BY ${cfg.order}`);
    });

    app.post(`/api/admin/${name}`, { preHandler: requireAdmin }, async (req, reply) => {
      const { cols, vals } = pick(cfg, req.body ?? {});
      if (!cols.length) return reply.code(400).send({ error: 'No data provided' });
      try {
        const row = await one(
          `INSERT INTO ${cfg.table} (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`,
          vals,
        );
        return row;
      } catch (e) {
        return dbError(e, reply);
      }
    });

    app.put(`/api/admin/${name}/:id`, { preHandler: requireAdmin }, async (req, reply) => {
      const id = Number((req.params as any).id);
      const { cols, vals } = pick(cfg, req.body ?? {});
      if (!cols.length) return reply.code(400).send({ error: 'No data provided' });
      try {
        const row = await one(
          `UPDATE ${cfg.table} SET ${cols.map((c, i) => `${c}=$${i + 1}`).join(',')} WHERE id=$${cols.length + 1} RETURNING *`,
          [...vals, id],
        );
        if (!row) return reply.code(404).send({ error: 'Not found' });
        return row;
      } catch (e) {
        return dbError(e, reply);
      }
    });
  }

  // ---------- Người dùng ----------
  const userBody = z.object({
    email: z.string().email('Invalid email address'),
    fullName: z.string().min(1, 'Enter the full name'),
    password: z.string().min(8, 'Password must be at least 8 characters').optional().or(z.literal('')),
    positionId: z.number().int().nullable().optional(),
    departmentId: z.number().int().nullable().optional(),
    homeCompanyId: z.number().int().nullable().optional(),
    isAdmin: z.boolean().optional(),
    active: z.boolean().optional(),
    roles: z.array(z.object({ companyId: z.number().int(), role: z.enum(ROLES) })).optional(),
  });

  app.get('/api/admin/users', { preHandler: requireAdmin }, async () => {
    return query(
      `SELECT u.id, u.email, u.full_name, u.position_id, u.department_id, u.home_company_id,
              u.is_admin, u.active, (u.pin_hash IS NOT NULL) AS has_pin, u.created_at,
              u.lang, p.name AS position_name, p.name_vi AS position_name_vi, d.name AS department_name, d.name_vi AS department_name_vi,
              COALESCE(json_agg(json_build_object('companyId', uc.company_id, 'role', uc.role))
                       FILTER (WHERE uc.user_id IS NOT NULL), '[]') AS roles
         FROM users u
         LEFT JOIN positions p ON p.id=u.position_id
         LEFT JOIN departments d ON d.id=u.department_id
         LEFT JOIN user_companies uc ON uc.user_id=u.id
        GROUP BY u.id, p.id, d.id
        ORDER BY u.full_name`,
    );
  });

  app.post('/api/admin/users', { preHandler: requireAdmin }, async (req, reply) => {
    const b = userBody.safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: b.error.issues[0].message });
    if (!b.data.password) return reply.code(400).send({ error: 'Enter an initial password' });
    try {
      const id = await tx(async (c) => {
        const r = await c.query(
          `INSERT INTO users (email, full_name, password_hash, position_id, department_id, home_company_id, is_admin, active, must_change_pw)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,TRUE) RETURNING id`,
          [
            b.data.email.toLowerCase(),
            b.data.fullName,
            await hashSecret(b.data.password!),
            b.data.positionId ?? null,
            b.data.departmentId ?? null,
            b.data.homeCompanyId ?? null,
            b.data.isAdmin ?? false,
            b.data.active ?? true,
          ],
        );
        for (const r2 of b.data.roles ?? []) {
          await c.query('INSERT INTO user_companies (user_id, company_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [
            r.rows[0].id,
            r2.companyId,
            r2.role,
          ]);
        }
        return r.rows[0].id as number;
      });
      return { id };
    } catch (e) {
      return dbError(e, reply);
    }
  });

  app.put('/api/admin/users/:id', { preHandler: requireAdmin }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const b = userBody.partial().safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: b.error.issues[0].message });
    const d = b.data;
    try {
      await tx(async (c) => {
        await c.query(
          `UPDATE users SET
             email = COALESCE($2, email), full_name = COALESCE($3, full_name),
             position_id = CASE WHEN $4::boolean THEN $5 ELSE position_id END,
             department_id = CASE WHEN $6::boolean THEN $7 ELSE department_id END,
             home_company_id = CASE WHEN $8::boolean THEN $9 ELSE home_company_id END,
             is_admin = COALESCE($10, is_admin), active = COALESCE($11, active)
           WHERE id=$1`,
          [
            id,
            d.email?.toLowerCase() ?? null,
            d.fullName ?? null,
            d.positionId !== undefined, d.positionId ?? null,
            d.departmentId !== undefined, d.departmentId ?? null,
            d.homeCompanyId !== undefined, d.homeCompanyId ?? null,
            d.isAdmin ?? null,
            d.active ?? null,
          ],
        );
        if (d.password) {
          await c.query('UPDATE users SET password_hash=$2, must_change_pw=TRUE WHERE id=$1', [id, await hashSecret(d.password)]);
        }
        if (d.roles) {
          await c.query('DELETE FROM user_companies WHERE user_id=$1', [id]);
          for (const r2 of d.roles) {
            await c.query('INSERT INTO user_companies (user_id, company_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [
              id,
              r2.companyId,
              r2.role,
            ]);
          }
        }
      });
      return { ok: true };
    } catch (e) {
      return dbError(e, reply);
    }
  });

  // Admin đặt lại PIN của người dùng (người dùng đặt lại PIN mới sau đó)
  app.post('/api/admin/users/:id/reset-pin', { preHandler: requireAdmin }, async (req) => {
    const id = Number((req.params as any).id);
    await query('UPDATE users SET pin_hash=NULL, pin_failed=0, pin_locked_until=NULL WHERE id=$1', [id]);
    return { ok: true };
  });
  // ---------- Nhập người dùng hàng loạt từ CSV (xem trước + tạo) ----------
  const importRow = z.object({
    email: z.string().default(''), fullName: z.string().default(''), positionCode: z.string().optional(), companyCode: z.string().optional(),
    departmentCode: z.string().optional(), roles: z.string().optional(), lang: z.string().optional(), password: z.string().optional(),
  });
  app.post('/api/admin/users/import', { preHandler: requireAdmin }, async (req, reply) => {
    const b = z.object({ dryRun: z.boolean().default(true), rows: z.array(importRow).min(1).max(1000) }).safeParse(req.body);
    if (!b.success) return reply.code(400).send({ error: 'Invalid parameters' });

    const companies = new Map((await query<any>('SELECT id, code FROM companies WHERE active')).map((c) => [c.code.toLowerCase(), c.id as number]));
    const positions = new Map((await query<any>('SELECT id, code FROM positions WHERE active')).map((p) => [p.code.toLowerCase(), p.id as number]));
    const depts = new Map((await query<any>('SELECT id, company_id, code FROM departments WHERE active')).map((d) => [`${d.company_id}|${d.code.toLowerCase()}`, d.id as number]));
    const existing = new Set((await query<any>('SELECT email FROM users')).map((u) => u.email.toLowerCase()));
    const seen = new Set<string>();
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const strong = () => `${randomBytes(18).toString('base64').replace(/[+/=]/g, '').slice(0, 12)}a9!`;

    type Err = { code: string; value?: string };
    const out = b.data.rows.map((r, i) => {
      const errors: Err[] = [];
      const email = r.email.trim().toLowerCase();
      if (!emailRe.test(email)) errors.push({ code: 'email_invalid', value: r.email });
      else if (existing.has(email)) errors.push({ code: 'email_exists', value: email });
      else if (seen.has(email)) errors.push({ code: 'email_duplicate', value: email });
      seen.add(email);
      if (!r.fullName.trim()) errors.push({ code: 'name_missing' });
      const posCode = r.positionCode?.trim();
      const positionId = posCode ? positions.get(posCode.toLowerCase()) ?? null : null;
      if (posCode && !positionId) errors.push({ code: 'position_unknown', value: posCode });
      const coCode = r.companyCode?.trim();
      const all = coCode?.toLowerCase() === 'all';
      const companyId = coCode && !all ? companies.get(coCode.toLowerCase()) ?? null : null;
      if (coCode && !all && !companyId) errors.push({ code: 'company_unknown', value: coCode });
      const dCode = r.departmentCode?.trim();
      let departmentId: number | null = null;
      if (dCode) {
        if (!companyId) errors.push({ code: 'department_needs_company', value: dCode });
        else { departmentId = depts.get(`${companyId}|${dCode.toLowerCase()}`) ?? null; if (!departmentId) errors.push({ code: 'department_unknown', value: dCode }); }
      }
      const roles = (r.roles ?? '').split(/[;,|]/).map((x) => x.trim().toLowerCase()).filter(Boolean);
      for (const ro of roles) if (!(ROLES as readonly string[]).includes(ro)) errors.push({ code: 'role_unknown', value: ro });
      if (roles.length && !coCode) errors.push({ code: 'roles_need_company' });
      const lang = (r.lang?.trim().toLowerCase() || 'en');
      if (lang !== 'en' && lang !== 'vi') errors.push({ code: 'lang_invalid', value: r.lang });
      if (r.password && r.password.length < 8) errors.push({ code: 'password_short' });
      return { line: i + 2, email, fullName: r.fullName.trim(), positionId, companyId, all, departmentId, roles, lang: lang as 'en' | 'vi', password: r.password || undefined, errors };
    });

    const valid = out.filter((o) => !o.errors.length);
    if (b.data.dryRun) {
      return { dryRun: true, total: out.length, valid: valid.length, rows: out.map((o) => ({ line: o.line, email: o.email, fullName: o.fullName, ok: !o.errors.length, errors: o.errors })) };
    }

    const created: { email: string; fullName: string; password: string }[] = [];
    await tx(async (c) => {
      for (const o of valid) {
        const password = o.password ?? strong();
        const r = await c.query(
          `INSERT INTO users (email, full_name, password_hash, position_id, department_id, home_company_id, lang, must_change_pw)
           VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE) RETURNING id`,
          [o.email, o.fullName, await hashSecret(password), o.positionId, o.departmentId, o.companyId, o.lang]);
        const targets = o.all ? [...companies.values()] : o.companyId ? [o.companyId] : [];
        for (const co of targets) for (const role of o.roles) {
          await c.query('INSERT INTO user_companies (user_id, company_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [r.rows[0].id, co, role]);
        }
        created.push({ email: o.email, fullName: o.fullName, password });
      }
    });
    await query(`INSERT INTO audit_logs (user_id, action, entity, detail, ip) VALUES ($1,'users_import','user',$2,$3)`, [req.me!.id, JSON.stringify({ created: created.length, skipped: out.length - created.length }), req.ip]);
    return { dryRun: false, total: out.length, created, skipped: out.filter((o) => o.errors.length).map((o) => ({ line: o.line, email: o.email, errors: o.errors })) };
  });
}
