import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, pool, query, tx } from './db.js';
import { canSeeCompany, isCompanyViewer, requireAuth, rolesIn, type AuthUser } from './auth.js';
import { budgetStatus } from './budget.js';
import { HttpError } from './workflow.js';
import { localMonthSql } from './tz.js';

export const canManageBudget = (u: AuthUser, companyId: number) =>
  u.isAdmin || rolesIn(u, companyId).some((r) => r === 'finance_director' || r === 'ceo');

export async function budgetRoutes(app: FastifyInstance) {
  // Danh sách ngân sách của một tháng kèm mức sử dụng
  app.get('/api/budgets', { preHandler: requireAuth }, async (req) => {
    const q = z.object({
      companyId: z.coerce.number().int(), year: z.coerce.number().int(), month: z.coerce.number().int().min(1).max(12),
    }).parse(req.query);
    if (!isCompanyViewer(req.me!, q.companyId)) throw new HttpError(403, 'Permission denied');
    const items = await query(
      `SELECT b.id, b.department_id, b.category_id, b.amount, b.block_on_exceed, b.note,
              d.name AS department_name, d.name_vi AS department_name_vi, ec.name AS category_name, ec.name_vi AS category_name_vi,
              COALESCE(u.actual,0) AS actual, COALESCE(u.pending,0) AS pending
         FROM budgets b JOIN departments d ON d.id=b.department_id JOIN expense_categories ec ON ec.id=b.category_id
         LEFT JOIN LATERAL (
           SELECT sum(round(l.amount*(1+l.vat_rate/100))) FILTER (WHERE pr.status IN ('approved','paid')) AS actual,
                  sum(round(l.amount*(1+l.vat_rate/100))) FILTER (WHERE pr.status='pending') AS pending
             FROM request_lines l JOIN payment_requests pr ON pr.id=l.request_id
            WHERE l.category_id=b.category_id AND pr.company_id=b.company_id AND pr.department_id=b.department_id
              AND pr.status IN ('pending','approved','paid') AND ${localMonthSql('pr.submitted_at')}=make_date(b.year,b.month,1)
         ) u ON TRUE
        WHERE b.company_id=$1 AND b.year=$2 AND b.month=$3
        ORDER BY d.name, ec.name`, [q.companyId, q.year, q.month]);
    return { items, canManage: canManageBudget(req.me!, q.companyId) };
  });

  // Tạo / cập nhật ngân sách cho một hoặc nhiều tháng
  app.post('/api/budgets', { preHandler: requireAuth }, async (req) => {
    const b = z.object({
      companyId: z.number().int(), departmentId: z.number().int(), categoryId: z.number().int(), year: z.number().int(),
      months: z.array(z.number().int().min(1).max(12)).min(1),
      amount: z.number().min(0).max(1e13), blockOnExceed: z.boolean().default(false), note: z.string().max(500).optional(),
    }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid parameters');
    const d = b.data;
    if (!canManageBudget(req.me!, d.companyId)) throw new HttpError(403, 'Permission denied');
    await tx(async (c) => {
      for (const m of d.months) {
        await c.query(
          `INSERT INTO budgets (company_id, department_id, category_id, year, month, amount, block_on_exceed, note, updated_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (company_id, department_id, category_id, year, month)
           DO UPDATE SET amount=EXCLUDED.amount, block_on_exceed=EXCLUDED.block_on_exceed, note=EXCLUDED.note, updated_by=EXCLUDED.updated_by, updated_at=now()`,
          [d.companyId, d.departmentId, d.categoryId, d.year, m, d.amount, d.blockOnExceed, d.note ?? null, req.me!.id]);
      }
    });
    await query(`INSERT INTO audit_logs (user_id, action, entity, detail, ip) VALUES ($1,'budget_upsert','budget',$2,$3)`, [req.me!.id, JSON.stringify(d), req.ip]);
    return { ok: true };
  });

  // Sửa một dòng ngân sách (một tháng)
  app.put('/api/budgets/:id', { preHandler: requireAuth }, async (req) => {
    const id = Number((req.params as any).id);
    const b = z.object({ amount: z.number().min(0).max(1e13), blockOnExceed: z.boolean(), note: z.string().max(500).nullable().optional() }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid parameters');
    const cur = await one<any>('SELECT * FROM budgets WHERE id=$1', [id]);
    if (!cur) throw new HttpError(404, 'Not found');
    if (!canManageBudget(req.me!, cur.company_id)) throw new HttpError(403, 'Permission denied');
    await query('UPDATE budgets SET amount=$2, block_on_exceed=$3, note=$4, updated_by=$5, updated_at=now() WHERE id=$1', [id, b.data.amount, b.data.blockOnExceed, b.data.note ?? null, req.me!.id]);
    return { ok: true };
  });

  app.delete('/api/budgets/:id', { preHandler: requireAuth }, async (req) => {
    const id = Number((req.params as any).id);
    const cur = await one<any>('SELECT * FROM budgets WHERE id=$1', [id]);
    if (!cur) throw new HttpError(404, 'Not found');
    if (!canManageBudget(req.me!, cur.company_id)) throw new HttpError(403, 'Permission denied');
    await query('DELETE FROM budgets WHERE id=$1', [id]);
    return { ok: true };
  });

  // Sao chép ngân sách từ tháng khác
  app.post('/api/budgets/copy', { preHandler: requireAuth }, async (req) => {
    const b = z.object({
      companyId: z.number().int(), fromYear: z.number().int(), fromMonth: z.number().int().min(1).max(12),
      toYear: z.number().int(), toMonth: z.number().int().min(1).max(12),
    }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid parameters');
    const d = b.data;
    if (!canManageBudget(req.me!, d.companyId)) throw new HttpError(403, 'Permission denied');
    const r = await pool.query(
      `INSERT INTO budgets (company_id, department_id, category_id, year, month, amount, block_on_exceed, note, updated_by)
       SELECT company_id, department_id, category_id, $4, $5, amount, block_on_exceed, note, $6 FROM budgets WHERE company_id=$1 AND year=$2 AND month=$3
       ON CONFLICT (company_id, department_id, category_id, year, month) DO NOTHING`,
      [d.companyId, d.fromYear, d.fromMonth, d.toYear, d.toMonth, req.me!.id]);
    return { copied: r.rowCount };
  });

  // Xem trước tình trạng ngân sách khi lập phiếu
  app.post('/api/budget/preview', { preHandler: requireAuth }, async (req) => {
    const b = z.object({
      companyId: z.number().int(), departmentId: z.number().int().nullable().optional(), excludeId: z.number().int().nullable().optional(),
      lines: z.array(z.object({ categoryId: z.number().int().nullable().optional(), amount: z.number(), vatRate: z.number().default(0) })),
    }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid parameters');
    if (!canSeeCompany(req.me!, b.data.companyId)) throw new HttpError(403, 'You do not have access to this company');
    const rows = await budgetStatus(pool, {
      companyId: b.data.companyId, departmentId: b.data.departmentId ?? null, excludeId: b.data.excludeId,
      lines: b.data.lines.map((l) => ({ categoryId: l.categoryId ?? null, amount: l.amount, vatRate: l.vatRate })),
    });
    return { rows, blocked: rows.some((r) => r.blocked), exceeded: rows.some((r) => r.exceeded) };
  });
}
