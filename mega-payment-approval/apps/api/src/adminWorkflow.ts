import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, query, tx } from './db.js';
import { requireAdmin } from './auth.js';
import { APPROVER_TYPES, HttpError, TYPE_LABEL } from './workflow.js';
import { fill, fmtVnd, processEmailQueue, sendTestEmail, toHtml, type TemplateCode } from './mailer.js';
import { config } from './config.js';

const SAMPLE = {
  recipient: 'Nguyen Van An', code: 'HCM-2026-00123', title: 'Warehouse rent – December', requester: 'Tran Thi Bich',
  amount: fmtVnd(96_000_000), company: 'MEGA We Care – Ho Chi Minh', link: `${config.webUrl}/requests/1`,
  note: 'Please attach the signed contract.', actor: 'Le Van Hung', step: '2 / 3', voucher: 'PC-0001',
};

export async function adminWorkflowRoutes(app: FastifyInstance) {
  /* ---------- Luồng duyệt theo chức danh ---------- */
  app.get('/api/admin/chains', { preHandler: requireAdmin }, async () => {
    const positions = await query<any>('SELECT id, code, name, name_vi, level, active FROM positions ORDER BY level, name');
    const steps = await query<any>('SELECT position_id, step_no, approver_type FROM approval_chain_steps ORDER BY position_id, step_no');
    return {
      types: APPROVER_TYPES.map((t) => ({ value: t, ...TYPE_LABEL[t] })),
      positions: positions.map((p) => ({ ...p, steps: steps.filter((s) => s.position_id === p.id).map((s) => s.approver_type) })),
    };
  });

  app.put('/api/admin/chains/:positionId', { preHandler: requireAdmin }, async (req) => {
    const positionId = Number((req.params as any).positionId);
    const b = z.object({ steps: z.array(z.enum(APPROVER_TYPES as [string, ...string[]])).max(3, 'A chain can have at most 3 steps') }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, b.error.issues[0].message);
    if (!(await one('SELECT 1 FROM positions WHERE id=$1', [positionId]))) throw new HttpError(404, 'Position not found');
    await tx(async (c) => {
      await c.query('DELETE FROM approval_chain_steps WHERE position_id=$1', [positionId]);
      let i = 1;
      for (const t of b.data.steps) await c.query('INSERT INTO approval_chain_steps (position_id, step_no, approver_type) VALUES ($1,$2,$3)', [positionId, i++, t]);
    });
    return { ok: true };
  });

  /* ---------- Mẫu email ---------- */
  app.get('/api/admin/email-templates', { preHandler: requireAdmin }, async () => ({
    items: await query('SELECT * FROM email_templates ORDER BY code'),
    variables: Object.keys(SAMPLE),
  }));

  app.put('/api/admin/email-templates/:code', { preHandler: requireAdmin }, async (req) => {
    const code = (req.params as any).code as string;
    const b = z.object({
      subject_en: z.string().min(1).max(300), body_en: z.string().min(1).max(8000),
      subject_vi: z.string().min(1).max(300), body_vi: z.string().min(1).max(8000),
    }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, 'Invalid parameters');
    const r = await one(
      `UPDATE email_templates SET subject_en=$2, body_en=$3, subject_vi=$4, body_vi=$5, updated_at=now() WHERE code=$1 RETURNING *`,
      [code, b.data.subject_en, b.data.body_en, b.data.subject_vi, b.data.body_vi]);
    if (!r) throw new HttpError(404, 'Unknown email template');
    return r;
  });

  app.post('/api/admin/email-templates/preview', { preHandler: requireAdmin }, async (req) => {
    const b = z.object({ subject: z.string(), body: z.string() }).parse(req.body);
    const subject = fill(b.subject, SAMPLE);
    const text = fill(b.body, SAMPLE);
    return { subject, text, html: toHtml(text) };
  });

  app.post('/api/admin/email-templates/:code/test', { preHandler: requireAdmin }, async (req) => {
    const code = (req.params as any).code as TemplateCode;
    if (!(await one('SELECT 1 FROM email_templates WHERE code=$1', [code]))) throw new HttpError(404, 'Unknown email template');
    const row = await sendTestEmail(req.me!.id, code);
    await processEmailQueue();
    return { ok: true, log: row, smtpConfigured: !!config.smtp.host };
  });

  /* ---------- Nhật ký email ---------- */
  app.get('/api/admin/email-logs', { preHandler: requireAdmin }, async (req) => {
    const q = z.object({ limit: z.coerce.number().int().min(1).max(200).default(100) }).parse(req.query);
    return {
      smtpConfigured: !!config.smtp.host,
      items: await query(
        `SELECT l.id, l.to_email, l.lang, l.template_code, l.subject, l.body, l.status, l.attempts, l.error, l.created_at, l.sent_at, pr.code AS request_code
           FROM email_logs l LEFT JOIN payment_requests pr ON pr.id=l.request_id ORDER BY l.id DESC LIMIT $1`, [q.limit]),
    };
  });
}
