import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, pool, query, tx } from './db.js';
import { canSeeCompany, isCompanyViewer, requireAuth, rolesIn } from './auth.js';
import { checkPin } from './security.js';
import { eligibility, decide, HttpError, type ApproverType, type ReqCtx } from './workflow.js';
import { enqueueEmail, fmtVnd, requestLink } from './mailer.js';

export async function approvalRoutes(app: FastifyInstance) {
  async function inbox(userId: number, companyId: number) {
    const rows = await query<any>(
      `SELECT pr.id, pr.code, pr.title, pr.total_amount, pr.payee_name, pr.submitted_at, pr.round, pr.company_id, pr.department_id,
              pr.over_budget, pr.requester_id, COALESCE(p.level,0) AS requester_level,
              rs.step_no, rs.approver_type, rs.activated_at,
              u.full_name AS requester_name, d.name AS department_name, d.name_vi AS department_name_vi,
              (SELECT count(*)::int FROM request_steps x WHERE x.request_id=pr.id AND x.round=pr.round AND x.status<>'skipped') AS step_total,
              (SELECT count(*)::int FROM request_steps x WHERE x.request_id=pr.id AND x.round=pr.round AND x.status<>'skipped' AND x.step_no<=rs.step_no) AS step_index
         FROM request_steps rs
         JOIN payment_requests pr ON pr.id=rs.request_id AND pr.round=rs.round
         JOIN users u ON u.id=pr.requester_id
         LEFT JOIN positions p ON p.id=u.position_id
         LEFT JOIN departments d ON d.id=pr.department_id
        WHERE rs.status='pending' AND pr.status='pending' AND pr.company_id=$1
        ORDER BY rs.activated_at ASC`, [companyId]);
    const cache = new Map<string, { ok: boolean; onBehalfOf: number | null }>();
    const out: any[] = [];
    for (const r of rows) {
      const key = `${r.approver_type}|${r.department_id}|${r.requester_id}|${r.requester_level}`;
      let el = cache.get(key);
      if (!el) { el = await eligibility(pool, userId, r.approver_type, r as ReqCtx); cache.set(key, el); }
      if (el.ok) out.push({ ...r, on_behalf_of: el.onBehalfOf });
    }
    return out;
  }

  app.get('/api/approvals/inbox', { preHandler: requireAuth }, async (req, reply) => {
    const q = z.object({ companyId: z.coerce.number().int() }).safeParse(req.query);
    if (!q.success) throw new HttpError(400, 'Missing companyId');
    if (!canSeeCompany(req.me!, q.data.companyId)) throw new HttpError(403, 'You do not have access to this company');
    const items = await inbox(req.me!.id, q.data.companyId);
    const names = await query<any>(`SELECT id, full_name FROM users WHERE id = ANY($1)`, [items.map((i) => i.on_behalf_of).filter(Boolean)]);
    const nm = new Map(names.map((n) => [n.id, n.full_name]));
    return { items: items.map((i) => ({ ...i, on_behalf_name: i.on_behalf_of ? nm.get(i.on_behalf_of) : null })) };
  });

  app.get('/api/approvals/count', { preHandler: requireAuth }, async (req) => {
    const q = z.object({ companyId: z.coerce.number().int() }).safeParse(req.query);
    if (!q.success || !canSeeCompany(req.me!, q.data.companyId)) return { count: 0 };
    return { count: (await inbox(req.me!.id, q.data.companyId)).length };
  });

  // Lịch sử quyết định của tôi
  app.get('/api/approvals/history', { preHandler: requireAuth }, async (req) => {
    const q = z.object({ companyId: z.coerce.number().int() }).parse(req.query);
    const items = await query(
      `SELECT rs.id, rs.step_no, rs.status, rs.acted_at, rs.note, pr.id AS request_id, pr.code, pr.title, pr.total_amount, pr.status AS request_status,
              u.full_name AS requester_name
         FROM request_steps rs JOIN payment_requests pr ON pr.id=rs.request_id JOIN users u ON u.id=pr.requester_id
        WHERE rs.acted_by=$1 AND pr.company_id=$2 ORDER BY rs.acted_at DESC LIMIT 100`, [req.me!.id, q.companyId]);
    return { items };
  });

  // Duyệt / trả lại / từ chối hàng loạt — xác nhận bằng PIN một lần cho cả lô
  app.post('/api/approvals/act', { preHandler: requireAuth }, async (req, reply) => {
    const b = z.object({
      ids: z.array(z.number().int()).min(1, 'Select at least one request').max(100),
      action: z.enum(['approve', 'return', 'reject']),
      pin: z.string().regex(/^\d{6}$/, 'PIN must be exactly 6 digits'),
      note: z.string().max(2000).optional(),
    }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, b.error.issues[0].message);
    const { ids, action, pin } = b.data;
    const note = b.data.note?.trim() || null;
    if (action !== 'approve' && !note) throw new HttpError(400, 'A note is required when returning or rejecting');

    const pr = await checkPin(req.me!.id, pin);
    if (!pr.ok) {
      const msg = pr.reason === 'no_pin' ? 'You have not set up a PIN yet'
        : pr.reason === 'locked' ? 'PIN is temporarily locked after too many wrong attempts'
        : `Incorrect PIN (${pr.remaining} attempts left)`;
      return reply.code(403).send({ error: msg, reason: pr.reason });
    }

    const results: { id: number; ok: boolean; error?: string; result?: string }[] = [];
    for (const id of ids) {
      try {
        const r = await tx((c) => decide(c, id, req.me!.id, action, note));
        results.push({ id, ok: true, result: r.result });
        await query(`INSERT INTO audit_logs (user_id, action, entity, entity_id, detail, ip) VALUES ($1,$2,'request',$3,$4,$5)`,
          [req.me!.id, `act_${action}`, String(id), JSON.stringify({ batch: ids.length }), req.ip]);
      } catch (e: any) {
        results.push({ id, ok: false, error: e.statusCode && e.statusCode < 500 ? e.message : 'System error, please try again' });
      }
    }
    return { results, okCount: results.filter((r) => r.ok).length };
  });

  /* ================= Kế toán ================= */
  const accountantOnly = (user: any, companyId: number) => {
    const roles = rolesIn(user, companyId);
    return user.isAdmin || roles.includes('accountant') || roles.includes('chief_accountant');
  };

  app.get('/api/accounting', { preHandler: requireAuth }, async (req) => {
    const q = z.object({ companyId: z.coerce.number().int(), tab: z.enum(['unassigned', 'mine', 'approved', 'paid']).default('approved') }).parse(req.query);
    if (!isCompanyViewer(req.me!, q.companyId)) throw new HttpError(403, 'Permission denied');
    const where = ['pr.company_id=$1'];
    const params: any[] = [q.companyId];
    if (q.tab === 'paid') where.push(`pr.status='paid'`);
    else where.push(`pr.status='approved'`);
    if (q.tab === 'unassigned') where.push('pr.accountant_id IS NULL');
    if (q.tab === 'mine') { params.push(req.me!.id); where.push(`pr.accountant_id=$${params.length}`); }
    const items = await query(
      `SELECT pr.id, pr.code, pr.title, pr.total_amount, pr.payee_name, pr.payee_bank, pr.payee_account, pr.approved_at, pr.paid_at, pr.voucher_no,
              pr.accountant_id, pr.accountant_preferred, a.full_name AS accountant_name, u.full_name AS requester_name,
              d.name AS department_name, d.name_vi AS department_name_vi
         FROM payment_requests pr JOIN users u ON u.id=pr.requester_id
         LEFT JOIN users a ON a.id=pr.accountant_id LEFT JOIN departments d ON d.id=pr.department_id
        WHERE ${where.join(' AND ')} ORDER BY COALESCE(pr.paid_at, pr.approved_at) DESC LIMIT 200`, params);
    const counts = await query(
      `SELECT count(*) FILTER (WHERE status='approved' AND accountant_id IS NULL)::int AS unassigned,
              count(*) FILTER (WHERE status='approved' AND accountant_id=$2)::int AS mine,
              count(*) FILTER (WHERE status='approved')::int AS approved,
              count(*) FILTER (WHERE status='paid')::int AS paid
         FROM payment_requests WHERE company_id=$1`, [q.companyId, req.me!.id]);
    return { items, counts: counts[0] };
  });

  async function loadApproved(id: number) {
    const r = await one<any>(`SELECT pr.*, c.name AS company_name FROM payment_requests pr JOIN companies c ON c.id=pr.company_id WHERE pr.id=$1`, [id]);
    if (!r) throw new HttpError(404, 'Request not found');
    if (r.status !== 'approved') throw new HttpError(409, 'The request is not awaiting accounting');
    return r;
  }

  // Kế toán nhận phiếu chưa phân công
  app.post('/api/accounting/:id/claim', { preHandler: requireAuth }, async (req) => {
    const id = Number((req.params as any).id);
    const r = await loadApproved(id);
    if (!accountantOnly(req.me!, r.company_id) || !rolesIn(req.me!, r.company_id).some((x) => ['accountant', 'chief_accountant'].includes(x))) throw new HttpError(403, 'Only accountants can do this');
    if (r.accountant_id) throw new HttpError(409, 'This request is already assigned');
    await tx(async (c) => {
      await c.query('UPDATE payment_requests SET accountant_id=$2, updated_at=now() WHERE id=$1', [id, req.me!.id]);
      await c.query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round, note) VALUES ($1,$2,'assigned','approved','approved',$3,NULL)`, [id, req.me!.id, r.round]);
    });
    return { ok: true };
  });

  // Kế toán trưởng phân công / đổi người
  app.post('/api/accounting/:id/assign', { preHandler: requireAuth }, async (req) => {
    const id = Number((req.params as any).id);
    const b = z.object({ accountantId: z.number().int() }).parse(req.body);
    const r = await loadApproved(id);
    if (!req.me!.isAdmin && !rolesIn(req.me!, r.company_id).includes('chief_accountant')) throw new HttpError(403, 'Only chief accountants can assign requests');
    const ok = await one(`SELECT 1 FROM user_companies uc JOIN users u ON u.id=uc.user_id WHERE uc.user_id=$1 AND uc.company_id=$2 AND uc.role IN ('accountant','chief_accountant') AND u.active`, [b.accountantId, r.company_id]);
    if (!ok) throw new HttpError(400, 'This accountant does not belong to the company');
    await tx(async (c) => {
      await c.query('UPDATE payment_requests SET accountant_id=$2, updated_at=now() WHERE id=$1', [id, b.accountantId]);
      await c.query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round, note) VALUES ($1,$2,'assigned','approved','approved',$3,$4)`,
        [id, req.me!.id, r.round, (await c.query('SELECT full_name FROM users WHERE id=$1', [b.accountantId])).rows[0].full_name]);
      const actor = (await c.query('SELECT full_name FROM users WHERE id=$1', [req.me!.id])).rows[0].full_name;
      await enqueueEmail(c, b.accountantId, 'request_assigned', id, { code: r.code, title: r.title, amount: fmtVnd(r.total_amount), actor, link: requestLink(id) });
    });
    return { ok: true };
  });

  // Kế toán hoàn tất chi
  app.post('/api/accounting/:id/pay', { preHandler: requireAuth }, async (req) => {
    const id = Number((req.params as any).id);
    const b = z.object({ voucherNo: z.string().trim().min(1, 'Enter the payment voucher number').max(60), note: z.string().max(1000).optional() }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, b.error.issues[0].message);
    const r = await loadApproved(id);
    const roles = rolesIn(req.me!, r.company_id);
    const isAcc = roles.includes('accountant') || roles.includes('chief_accountant') || req.me!.isAdmin;
    if (!isAcc) throw new HttpError(403, 'Only accountants can do this');
    if (r.accountant_id && r.accountant_id !== req.me!.id && !roles.includes('chief_accountant') && !req.me!.isAdmin) {
      throw new HttpError(403, 'You are not the accountant assigned to this request');
    }
    await tx(async (c) => {
      await c.query(`UPDATE payment_requests SET status='paid', paid_at=now(), paid_by=$2, voucher_no=$3, pay_note=$4, accountant_id=COALESCE(accountant_id,$2), completed_at=now(), updated_at=now() WHERE id=$1`, [id, req.me!.id, b.data.voucherNo, b.data.note ?? null]);
      await c.query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round, note) VALUES ($1,$2,'paid','approved','paid',$3,$4)`, [id, req.me!.id, r.round, `${b.data.voucherNo}${b.data.note ? ' – ' + b.data.note : ''}`]);
      await enqueueEmail(c, r.requester_id, 'request_paid', id, { code: r.code, title: r.title, amount: fmtVnd(r.total_amount), voucher: b.data.voucherNo, link: requestLink(id) });
    });
    return { ok: true };
  });

  /* ================= Ủy quyền ================= */
  app.get('/api/delegations', { preHandler: requireAuth }, async (req) => {
    const rows = await query(
      `SELECT d.*, a.full_name AS delegator_name, b.full_name AS delegate_name,
              (d.active AND CURRENT_DATE BETWEEN d.from_date AND d.to_date) AS in_effect
         FROM delegations d JOIN users a ON a.id=d.delegator_id JOIN users b ON b.id=d.delegate_id
        WHERE d.delegator_id=$1 OR d.delegate_id=$1 ${req.me!.isAdmin ? 'OR TRUE' : ''} ORDER BY d.from_date DESC`, [req.me!.id]);
    return { items: rows };
  });

  app.get('/api/delegations/candidates', { preHandler: requireAuth }, async (req) => {
    return query(`SELECT DISTINCT u.id, u.full_name, u.email FROM users u JOIN user_companies uc ON uc.user_id=u.id
                   WHERE u.active AND u.id<>$1 AND uc.company_id IN (SELECT company_id FROM user_companies WHERE user_id=$1) ORDER BY u.full_name`, [req.me!.id]);
  });

  app.post('/api/delegations', { preHandler: requireAuth }, async (req) => {
    const b = z.object({
      delegateId: z.number().int(),
      fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      note: z.string().max(500).optional(),
    }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid parameters');
    if (b.data.toDate < b.data.fromDate) throw new HttpError(400, 'End date must be on or after the start date');
    const ok = await one('SELECT 1 FROM users WHERE id=$1 AND active AND id<>$2', [b.data.delegateId, req.me!.id]);
    if (!ok) throw new HttpError(400, 'Delegate must be a different active user');
    return one(`INSERT INTO delegations (delegator_id, delegate_id, from_date, to_date, note) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [req.me!.id, b.data.delegateId, b.data.fromDate, b.data.toDate, b.data.note ?? null]);
  });

  app.post('/api/delegations/:id/revoke', { preHandler: requireAuth }, async (req) => {
    const id = Number((req.params as any).id);
    const d = await one<any>('SELECT * FROM delegations WHERE id=$1', [id]);
    if (!d) throw new HttpError(404, 'Not found');
    if (d.delegator_id !== req.me!.id && !req.me!.isAdmin) throw new HttpError(403, 'Permission denied');
    await query('UPDATE delegations SET active=FALSE WHERE id=$1', [id]);
    return { ok: true };
  });

  /* ================= Ngôn ngữ người dùng ================= */
  app.put('/api/me/lang', { preHandler: requireAuth }, async (req) => {
    const b = z.object({ lang: z.enum(['en', 'vi']) }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid language');
    await query('UPDATE users SET lang=$2 WHERE id=$1', [req.me!.id, b.data.lang]);
    return { ok: true };
  });
}
