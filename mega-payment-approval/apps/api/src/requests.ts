import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pipeline } from 'node:stream/promises';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { one, pool, query, tx } from './db.js';
import { canSeeCompany, isCompanyViewer, requireAuth, rolesIn, type AuthUser } from './auth.js';
import { config } from './config.js';
import { HttpError, eligibility, poolFor, startWorkflow, type ApproverType } from './workflow.js';
import { budgetStatus } from './budget.js';

const EDITABLE = ['draft', 'returned', 'rejected'];

const lineSchema = z.object({
  categoryId: z.number().int().nullable().optional(),
  description: z.string().min(1, 'Enter a description for every line'),
  amount: z.number().min(0).max(1e13),
  vatRate: z.number().min(0).max(100).default(0),
});

const requestSchema = z.object({
  companyId: z.number().int(),
  templateId: z.number().int().nullable().optional(),
  departmentId: z.number().int().nullable().optional(),
  title: z.string().min(1, 'Enter a request title').max(300),
  payeeName: z.string().max(200).nullable().optional(),
  payeeBank: z.string().max(200).nullable().optional(),
  payeeAccount: z.string().max(100).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional().or(z.literal('')),
  formData: z.record(z.string(), z.any()).optional(),
  accountantId: z.number().int().nullable().optional(),
  lines: z.array(lineSchema).default([]),
});

const lineTotal = (l: { amount: number; vatRate: number }) => Math.round(l.amount * (1 + l.vatRate / 100));

async function logEvent(
  c: PoolClient,
  requestId: number,
  actorId: number | null,
  action: string,
  fromStatus: string | null,
  toStatus: string | null,
  round: number,
  note?: string | null,
  step?: number | null,
) {
  await c.query(
    `INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, step, round, note)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [requestId, actorId, action, fromStatus, toStatus, step ?? null, round, note ?? null],
  );
}

async function nextCode(c: PoolClient, companyId: number): Promise<string> {
  const year = new Date().getFullYear();
  const co = await c.query('SELECT code FROM companies WHERE id=$1', [companyId]);
  const r = await c.query(
    `INSERT INTO code_counters (company_id, year, seq) VALUES ($1,$2,1)
     ON CONFLICT (company_id, year) DO UPDATE SET seq = code_counters.seq + 1 RETURNING seq`,
    [companyId, year],
  );
  return `${co.rows[0].code}-${year}-${String(r.rows[0].seq).padStart(5, '0')}`;
}

async function validateAccountant(accountantId: number | null | undefined, companyId: number) {
  if (!accountantId) return true;
  const r = await one(
    `SELECT 1 FROM user_companies uc JOIN users u ON u.id=uc.user_id
      WHERE uc.user_id=$1 AND uc.company_id=$2 AND uc.role IN ('accountant','chief_accountant') AND u.active`,
    [accountantId, companyId],
  );
  return !!r;
}

/** Quyền xem một phiếu */
function canView(user: AuthUser, r: { requester_id: number; company_id: number }) {
  return r.requester_id === user.id || isCompanyViewer(user, r.company_id);
}

/** Người duyệt (hoặc người được ủy quyền) cũng được xem phiếu của mình/được giao. */
export async function canViewReq(user: AuthUser, r: { id: number; requester_id: number; company_id: number }) {
  if (canView(user, r)) return true;
  if (await one('SELECT 1 FROM request_steps WHERE request_id=$1 AND acted_by=$2 LIMIT 1', [r.id, user.id])) return true;
  const ctx = await one<any>(
    `SELECT pr.*, COALESCE(p.level,0) AS requester_level FROM payment_requests pr JOIN users u ON u.id=pr.requester_id
       LEFT JOIN positions p ON p.id=u.position_id WHERE pr.id=$1`, [r.id]);
  if (!ctx) return false;
  const steps = await query<{ approver_type: ApproverType }>('SELECT approver_type FROM request_steps WHERE request_id=$1 AND round=$2', [r.id, ctx.round]);
  for (const s of steps) if ((await eligibility(pool, user.id, s.approver_type, ctx)).ok) return true;
  return false;
}

export async function loadFull(id: number, user?: AuthUser) {
  const r = await one<any>(
    `SELECT pr.*, u.full_name AS requester_name, u.email AS requester_email,
            c.name AS company_name, c.name_vi AS company_name_vi, c.code AS company_code,
            d.name AS department_name, d.name_vi AS department_name_vi, t.name AS template_name, t.name_vi AS template_name_vi,
            t.description AS template_description, t.description_vi AS template_description_vi, t.fields AS template_fields,
            t.require_attachment, t.code AS template_code, c.address AS company_address, a.full_name AS accountant_name, pb.full_name AS paid_by_name, COALESCE(rp.level,0) AS requester_level
       FROM payment_requests pr
       JOIN users u ON u.id=pr.requester_id
       LEFT JOIN positions rp ON rp.id=u.position_id
       LEFT JOIN users pb ON pb.id=pr.paid_by
       JOIN companies c ON c.id=pr.company_id
       LEFT JOIN departments d ON d.id=pr.department_id
       LEFT JOIN form_templates t ON t.id=pr.template_id
       LEFT JOIN users a ON a.id=pr.accountant_id
      WHERE pr.id=$1`,
    [id],
  );
  if (!r) return null;
  const [lines, attachments, events] = await Promise.all([
    query(
      `SELECT l.*, ec.name AS category_name, ec.name_vi AS category_name_vi FROM request_lines l
         LEFT JOIN expense_categories ec ON ec.id=l.category_id WHERE l.request_id=$1 ORDER BY l.sort, l.id`,
      [id],
    ),
    query('SELECT id, filename, mime, size, created_at FROM attachments WHERE request_id=$1 ORDER BY id', [id]),
    query(
      `SELECT e.*, u.full_name AS actor_name FROM request_events e
         LEFT JOIN users u ON u.id=e.actor_id WHERE e.request_id=$1 ORDER BY e.created_at, e.id`,
      [id],
    ),
  ]);
  const stepRows = await query<any>(
    `SELECT s.*, ab.full_name AS acted_name, ob.full_name AS on_behalf_name FROM request_steps s
       LEFT JOIN users ab ON ab.id=s.acted_by LEFT JOIN users ob ON ob.id=s.on_behalf_of
      WHERE s.request_id=$1 AND s.round=$2 ORDER BY s.step_no`, [id, r.round]);
  const steps: any[] = [];
  for (const s of stepRows) {
    let approvers: string[] = [];
    if (s.status === 'pending' || s.status === 'waiting') {
      const poolIds = await poolFor(pool, s.approver_type, r);
      approvers = (await query<any>('SELECT full_name FROM users WHERE id = ANY($1) ORDER BY full_name', [poolIds])).map((x) => x.full_name);
    }
    steps.push({ ...s, approvers });
  }
  let canAct: { stepNo: number; onBehalfOf: number | null } | null = null;
  const pend = stepRows.find((s) => s.status === 'pending');
  if (user && r.status === 'pending' && pend) {
    const el = await eligibility(pool, user.id, pend.approver_type, r);
    if (el.ok) canAct = { stepNo: pend.step_no, onBehalfOf: el.onBehalfOf };
  }
  const budget = await budgetStatus(pool, {
    companyId: r.company_id, departmentId: r.department_id, excludeId: id, at: r.submitted_at,
    lines: lines.map((l: any) => ({ categoryId: l.category_id, amount: l.amount, vatRate: Number(l.vat_rate) })),
  });
  return { ...r, lines, attachments, events, steps, canAct, budget };
}

async function writeLines(c: PoolClient, requestId: number, lines: z.infer<typeof lineSchema>[]) {
  await c.query('DELETE FROM request_lines WHERE request_id=$1', [requestId]);
  let i = 0;
  for (const l of lines) {
    await c.query(
      'INSERT INTO request_lines (request_id, category_id, description, amount, vat_rate, sort) VALUES ($1,$2,$3,$4,$5,$6)',
      [requestId, l.categoryId ?? null, l.description, l.amount, l.vatRate, i++],
    );
  }
}

function fail(reply: FastifyReply, code: number, error: string) {
  return reply.code(code).send({ error });
}

export async function requestRoutes(app: FastifyInstance) {
  fs.mkdirSync(config.uploadDir, { recursive: true });

  // ---------- Danh sách ----------
  app.get('/api/requests', { preHandler: requireAuth }, async (req, reply) => {
    const q = z
      .object({
        companyId: z.coerce.number().int(),
        scope: z.enum(['mine', 'company']).default('mine'),
        status: z.string().optional(),
        q: z.string().optional(),
        limit: z.coerce.number().int().min(1).max(200).default(50),
        offset: z.coerce.number().int().min(0).default(0),
      })
      .safeParse(req.query);
    if (!q.success) return fail(reply, 400, 'Invalid parameters');
    const user = req.me!;
    const { companyId, scope } = q.data;
    if (!canSeeCompany(user, companyId)) return fail(reply, 403, 'You do not have access to this company');
    if (scope === 'company' && !isCompanyViewer(user, companyId)) return fail(reply, 403, 'You cannot view all requests of this company');

    const where = ['pr.company_id=$1'];
    const params: any[] = [companyId];
    if (scope === 'mine') {
      params.push(user.id);
      where.push(`pr.requester_id=$${params.length}`);
    }
    if (q.data.status) {
      params.push(q.data.status.split(','));
      where.push(`pr.status = ANY($${params.length})`);
    }
    if (q.data.q) {
      params.push(`%${q.data.q}%`);
      where.push(`(pr.title ILIKE $${params.length} OR pr.code ILIKE $${params.length} OR pr.payee_name ILIKE $${params.length})`);
    }
    const w = where.join(' AND ');
    const total = await one<{ n: number }>(`SELECT count(*)::int AS n FROM payment_requests pr WHERE ${w}`, params);
    params.push(q.data.limit, q.data.offset);
    const items = await query(
      `SELECT pr.id, pr.code, pr.title, pr.status, pr.total_amount, pr.payee_name, pr.round, pr.due_date,
              pr.submitted_at, pr.created_at, pr.updated_at, pr.requester_id,
              u.full_name AS requester_name, d.name AS department_name, d.name_vi AS department_name_vi, a.full_name AS accountant_name
         FROM payment_requests pr
         JOIN users u ON u.id=pr.requester_id
         LEFT JOIN departments d ON d.id=pr.department_id
         LEFT JOIN users a ON a.id=pr.accountant_id
        WHERE ${w} ORDER BY pr.updated_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return { items, total: total!.n };
  });

  // Thống kê nhanh cho trang chủ
  app.get('/api/requests/summary', { preHandler: requireAuth }, async (req, reply) => {
    const q = z.object({ companyId: z.coerce.number().int() }).safeParse(req.query);
    if (!q.success) return fail(reply, 400, 'Missing companyId');
    if (!canSeeCompany(req.me!, q.data.companyId)) return fail(reply, 403, 'Permission denied');
    const rows = await query(
      `SELECT status, count(*)::int AS n, COALESCE(sum(total_amount),0) AS amount
         FROM payment_requests WHERE company_id=$1 AND requester_id=$2 GROUP BY status`,
      [q.data.companyId, req.me!.id],
    );
    return rows;
  });

  // ---------- Chi tiết ----------
  app.get('/api/requests/:id', { preHandler: requireAuth }, async (req, reply) => {
    const r = await loadFull(Number((req.params as any).id), req.me);
    if (!r) return fail(reply, 404, 'Request not found');
    if (!(await canViewReq(req.me!, r))) return fail(reply, 403, 'You do not have permission to view this request');
    return r;
  });

  // ---------- Tạo (nháp) ----------
  app.post('/api/requests', { preHandler: requireAuth }, async (req, reply) => {
    const b = requestSchema.safeParse(req.body);
    if (!b.success) return fail(reply, 400, b.error.issues[0].message);
    const user = req.me!;
    const d = b.data;
    if (!canSeeCompany(user, d.companyId)) return fail(reply, 403, 'You do not have access to this company');
    if (!(await validateAccountant(d.accountantId, d.companyId))) return fail(reply, 400, 'This accountant does not belong to the company');
    const total = d.lines.reduce((s, l) => s + lineTotal(l), 0);
    const id = await tx(async (c) => {
      const r = await c.query(
        `INSERT INTO payment_requests (company_id, template_id, requester_id, department_id, title, payee_name, payee_bank,
           payee_account, description, due_date, form_data, total_amount, accountant_id, accountant_preferred)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
        [
          d.companyId, d.templateId ?? null, user.id, d.departmentId ?? user.department?.id ?? null, d.title,
          d.payeeName ?? null, d.payeeBank ?? null, d.payeeAccount ?? null, d.description ?? null,
          d.dueDate || null, JSON.stringify(d.formData ?? {}), total, d.accountantId ?? null, !!d.accountantId,
        ],
      );
      await writeLines(c, r.rows[0].id, d.lines);
      await logEvent(c, r.rows[0].id, user.id, 'created', null, 'draft', 1);
      return r.rows[0].id as number;
    });
    return loadFull(id, req.me);
  });

  // ---------- Sửa (nháp / bị trả lại / bị từ chối) ----------
  app.put('/api/requests/:id', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const cur = await one<any>('SELECT * FROM payment_requests WHERE id=$1', [id]);
    if (!cur) return fail(reply, 404, 'Request not found');
    if (cur.requester_id !== req.me!.id) return fail(reply, 403, 'Only the requester can edit this request');
    if (!EDITABLE.includes(cur.status)) return fail(reply, 409, 'The request is in the approval process and cannot be edited');
    const b = requestSchema.safeParse({ ...(req.body as object), companyId: cur.company_id });
    if (!b.success) return fail(reply, 400, b.error.issues[0].message);
    const d = b.data;
    if (!(await validateAccountant(d.accountantId, cur.company_id))) return fail(reply, 400, 'This accountant does not belong to the company');
    const total = d.lines.reduce((s, l) => s + lineTotal(l), 0);
    await tx(async (c) => {
      await c.query(
        `UPDATE payment_requests SET template_id=$2, department_id=$3, title=$4, payee_name=$5, payee_bank=$6,
           payee_account=$7, description=$8, due_date=$9, form_data=$10, total_amount=$11, accountant_id=$12,
           accountant_preferred=$13, updated_at=now() WHERE id=$1`,
        [
          id, d.templateId ?? null, d.departmentId ?? null, d.title, d.payeeName ?? null, d.payeeBank ?? null,
          d.payeeAccount ?? null, d.description ?? null, d.dueDate || null, JSON.stringify(d.formData ?? {}), total,
          d.accountantId ?? null, !!d.accountantId,
        ],
      );
      await writeLines(c, id, d.lines);
      if (cur.status !== 'draft') await logEvent(c, id, req.me!.id, 'updated', cur.status, cur.status, cur.round);
    });
    return loadFull(id, req.me);
  });

  // ---------- Gửi duyệt / gửi lại ----------
  app.post('/api/requests/:id/submit', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const r = await loadFull(id, req.me);
    if (!r) return fail(reply, 404, 'Request not found');
    if (r.requester_id !== req.me!.id) return fail(reply, 403, 'Only the requester can submit this request');
    if (!EDITABLE.includes(r.status)) return fail(reply, 409, 'The request has already been submitted');
    if (!r.lines.length) return fail(reply, 400, 'The request needs at least one line item');
    if (!(r.total_amount > 0)) return fail(reply, 400, 'The total amount must be greater than 0');
    if (!r.payee_name) return fail(reply, 400, 'Enter the payee');
    if (r.require_attachment && !r.attachments.length) return fail(reply, 400, 'This form requires an attached document');
    for (const f of (r.template_fields ?? []) as any[]) {
      const v = r.form_data?.[f.key];
      if (f.required && (v === undefined || v === null || v === '' || v === false)) {
        return fail(reply, 400, `Please enter: ${f.label}`);
      }
    }
    const bs = await budgetStatus(pool, {
      companyId: r.company_id, departmentId: r.department_id, excludeId: id,
      lines: r.lines.map((l: any) => ({ categoryId: l.category_id, amount: l.amount, vatRate: Number(l.vat_rate) })),
    });
    const blocked = bs.filter((x) => x.blocked);
    if (blocked.length) throw new HttpError(409, `Budget exceeded and blocked: ${blocked.map((x) => x.categoryName).join(', ')}`);
    const overBudget = bs.some((x) => x.exceeded);
    const resubmit = r.status === 'returned' || r.status === 'rejected';
    const note = (req.body as any)?.note ?? null;
    await tx(async (c) => {
      const code = r.code ?? (await nextCode(c, r.company_id));
      const round = resubmit ? r.round + 1 : r.round;
      await c.query(
        `UPDATE payment_requests SET code=$2, status='pending', round=$3, current_step=1,
           submitted_at=now(), over_budget=$4, budget_note=$5, updated_at=now() WHERE id=$1`,
        [id, code, round, overBudget, overBudget ? JSON.stringify(bs.filter((x) => x.exceeded)) : null],
      );
      await logEvent(c, id, req.me!.id, resubmit ? 'resubmitted' : 'submitted', r.status, 'pending', round, note, 1);
      await startWorkflow(c, id);
    });
    return loadFull(id, req.me);
  });

  // ---------- Huỷ ----------
  app.post('/api/requests/:id/cancel', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const r = await one<any>('SELECT * FROM payment_requests WHERE id=$1', [id]);
    if (!r) return fail(reply, 404, 'Request not found');
    if (r.requester_id !== req.me!.id) return fail(reply, 403, 'Only the requester can cancel this request');
    if (!['draft', 'pending', 'returned', 'rejected'].includes(r.status)) return fail(reply, 409, 'The request cannot be cancelled in its current status');
    await tx(async (c) => {
      await c.query(`UPDATE payment_requests SET status='cancelled', completed_at=now(), updated_at=now() WHERE id=$1`, [id]);
      await logEvent(c, id, req.me!.id, 'cancelled', r.status, 'cancelled', r.round, (req.body as any)?.note ?? null);
    });
    return loadFull(id, req.me);
  });

  // ---------- Xoá nháp ----------
  app.delete('/api/requests/:id', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const r = await one<any>('SELECT * FROM payment_requests WHERE id=$1', [id]);
    if (!r) return fail(reply, 404, 'Request not found');
    if (r.requester_id !== req.me!.id) return fail(reply, 403, 'Permission denied');
    if (r.status !== 'draft' || r.code) return fail(reply, 409, 'Only drafts that were never submitted can be deleted');
    const files = await query<any>('SELECT stored_name FROM attachments WHERE request_id=$1', [id]);
    await query('DELETE FROM payment_requests WHERE id=$1', [id]);
    for (const f of files) fs.rm(path.join(config.uploadDir, f.stored_name), { force: true }, () => {});
    return { ok: true };
  });

  // ---------- Đính kèm ----------
  app.post('/api/requests/:id/attachments', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const r = await one<any>('SELECT * FROM payment_requests WHERE id=$1', [id]);
    if (!r) return fail(reply, 404, 'Request not found');
    if (r.requester_id !== req.me!.id) return fail(reply, 403, 'Permission denied');
    if (!EDITABLE.includes(r.status)) return fail(reply, 409, 'The request is in the approval process; attachments cannot be changed');
    const file = await (req as any).file();
    if (!file) return fail(reply, 400, 'No file selected');
    const ext = path.extname(file.filename).toLowerCase();
    const allowed = ['.pdf', '.png', '.jpg', '.jpeg', '.xlsx', '.xls', '.docx', '.doc', '.csv', '.txt'];
    if (!allowed.includes(ext)) return fail(reply, 400, `File type ${ext || ''} is not supported`);
    const stored = `${randomUUID()}${ext}`;
    const dest = path.join(config.uploadDir, stored);
    await pipeline(file.file, fs.createWriteStream(dest));
    if (file.file.truncated) {
      fs.rmSync(dest, { force: true });
      return fail(reply, 413, 'File exceeds 15MB');
    }
    const size = fs.statSync(dest).size;
    const row = await one(
      `INSERT INTO attachments (request_id, filename, stored_name, mime, size, uploaded_by)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, filename, mime, size, created_at`,
      [id, file.filename, stored, file.mimetype, size, req.me!.id],
    );
    return row;
  });

  app.get('/api/attachments/:id', { preHandler: requireAuth }, async (req, reply) => {
    const a = await one<any>(
      `SELECT a.*, pr.requester_id, pr.company_id FROM attachments a JOIN payment_requests pr ON pr.id=a.request_id WHERE a.id=$1`,
      [Number((req.params as any).id)],
    );
    if (!a) return fail(reply, 404, 'File not found');
    if (!(await canViewReq(req.me!, { id: a.request_id, requester_id: a.requester_id, company_id: a.company_id }))) return fail(reply, 403, 'Permission denied');
    reply.header('Content-Type', a.mime || 'application/octet-stream');
    reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.filename)}`);
    return reply.send(fs.createReadStream(path.join(config.uploadDir, a.stored_name)));
  });

  app.delete('/api/attachments/:id', { preHandler: requireAuth }, async (req, reply) => {
    const a = await one<any>(
      `SELECT a.*, pr.requester_id, pr.status FROM attachments a JOIN payment_requests pr ON pr.id=a.request_id WHERE a.id=$1`,
      [Number((req.params as any).id)],
    );
    if (!a) return fail(reply, 404, 'File not found');
    if (a.requester_id !== req.me!.id) return fail(reply, 403, 'Permission denied');
    if (!EDITABLE.includes(a.status)) return fail(reply, 409, 'Attachments cannot be removed while the request is being approved');
    await query('DELETE FROM attachments WHERE id=$1', [a.id]);
    fs.rm(path.join(config.uploadDir, a.stored_name), { force: true }, () => {});
    return { ok: true };
  });
}

export { rolesIn };
