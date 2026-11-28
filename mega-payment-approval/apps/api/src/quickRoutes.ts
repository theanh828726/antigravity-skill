import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { one, pool, query, tx } from './db.js';
import { checkPin } from './security.js';
import { decide, HttpError, TYPE_LABEL, type ApproverType } from './workflow.js';
import { resolveQuickToken } from './quick.js';

/**
 * Quick approve from email: a one-time link identifies the approver and the exact step;
 * the approver's PIN is still required for every decision (possession of the email + knowledge of the PIN).
 */
export async function quickRoutes(app: FastifyInstance) {
  const limit = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };

  app.get('/api/quick/:token', limit, async (req, reply) => {
    const st = await resolveQuickToken(pool, (req.params as any).token);
    if (!st.ok) return reply.code(404).send({ error: 'This link is invalid or has expired', reason: st.reason });
    const r = await one<any>(
      `SELECT pr.id, pr.code, pr.title, pr.total_amount, pr.payee_name, pr.over_budget, pr.round, pr.submitted_at,
              u.full_name AS requester_name, c.name AS company_name, c.name_vi AS company_name_vi,
              d.name AS department_name, d.name_vi AS department_name_vi, rs.approver_type, a.full_name AS approver_name,
              (SELECT count(*)::int FROM request_steps x WHERE x.request_id=pr.id AND x.round=pr.round AND x.status<>'skipped') AS step_total,
              (SELECT count(*)::int FROM request_steps x WHERE x.request_id=pr.id AND x.round=pr.round AND x.status<>'skipped' AND x.step_no<=rs.step_no) AS step_index
         FROM request_steps rs JOIN payment_requests pr ON pr.id=rs.request_id JOIN users u ON u.id=pr.requester_id
         JOIN companies c ON c.id=pr.company_id LEFT JOIN departments d ON d.id=pr.department_id JOIN users a ON a.id=$2
        WHERE rs.id=$1`, [st.stepId, st.userId]);
    return {
      request: { ...r, step_label: TYPE_LABEL[r.approver_type as ApproverType] },
      expiresAt: st.expiresAt,
    };
  });

  app.post('/api/quick/:token/act', limit, async (req, reply) => {
    const b = z.object({
      action: z.enum(['approve', 'return', 'reject']),
      pin: z.string().regex(/^\d{6}$/, 'PIN must be exactly 6 digits'),
      note: z.string().max(2000).optional(),
    }).safeParse(req.body);
    if (!b.success) throw new HttpError(400, b.error.issues[0].message);
    const note = b.data.note?.trim() || null;
    if (b.data.action !== 'approve' && !note) throw new HttpError(400, 'A note is required when returning or rejecting');

    const st = await resolveQuickToken(pool, (req.params as any).token);
    if (!st.ok) return reply.code(404).send({ error: 'This link is invalid or has expired', reason: st.reason });

    const pr = await checkPin(st.userId, b.data.pin);
    if (!pr.ok) {
      const msg = pr.reason === 'no_pin' ? 'You have not set up a PIN yet'
        : pr.reason === 'locked' ? 'PIN is temporarily locked after too many wrong attempts' : `Incorrect PIN (${pr.remaining} attempts left)`;
      return reply.code(403).send({ error: msg, reason: pr.reason });
    }

    const out = await tx(async (c) => {
      // atomic claim: the link works exactly once even with double clicks
      const claimed = await c.query('UPDATE quick_tokens SET used_at=now() WHERE id=$1 AND used_at IS NULL RETURNING id', [st.tokenId]);
      if (!claimed.rowCount) throw new HttpError(404, 'This link is invalid or has expired');
      return decide(c, st.requestId, st.userId, b.data.action, note);
    });
    await query(`INSERT INTO audit_logs (user_id, action, entity, entity_id, detail, ip) VALUES ($1,$2,'request',$3,$4,$5)`,
      [st.userId, `quick_${b.data.action}`, String(st.requestId), JSON.stringify({ via: 'email-link' }), req.ip]);
    return { ok: true, result: out.result };
  });
}
