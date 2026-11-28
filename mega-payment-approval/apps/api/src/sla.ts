import { query } from './db.js';
import { enqueueEmail, fmtVnd, requestLink } from './mailer.js';
import { createQuickLink } from './quick.js';
import { getSetting } from './settings.js';
import { localDate, TZ } from './tz.js';
import { approverIds, TYPE_LABEL, type ApproverType } from './workflow.js';
import { pool } from './db.js';

// Who is told when a step is badly overdue
const ESCALATE_TO: Partial<Record<ApproverType, string>> = {
  dept_head: 'branch_director', branch_director: 'finance_director', chief_accountant: 'finance_director', finance_director: 'ceo',
};

/** Language-neutral duration, e.g. "26h" or "3d 4h" */
export const fmtWait = (hours: number) => {
  const h = Math.max(0, Math.round(hours));
  return h < 48 ? `${h}h` : `${Math.floor(h / 24)}d ${h % 24}h`;
};

/** True when "now" is inside the allowed sending window (local business hours, optionally excluding Sundays). */
export function inSendWindow(s: { sendFrom: number; sendTo: number; sundays: boolean }, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hour12: false }).format(now)) % 24;
  const dow = new Date(`${localDate(now)}T12:00:00Z`).getUTCDay(); // 0 = Sunday in the business time zone
  return hour >= s.sendFrom && hour < s.sendTo && (s.sundays || dow !== 0);
}

export interface SlaResult { skipped?: 'disabled' | 'outside-window'; reminders: number; escalations: number; accounting: number }

/** Send overdue reminders / escalations / accounting reminders. Safe to call repeatedly: every item has its own "last reminded" clock. */
export async function runSla(opts: { force?: boolean } = {}): Promise<SlaResult> {
  const s = await getSetting('sla');
  const result: SlaResult = { reminders: 0, escalations: 0, accounting: 0 };
  if (!opts.force) {
    if (!s.enabled) return { ...result, skipped: 'disabled' };
    if (!inSendWindow(s)) return { ...result, skipped: 'outside-window' };
  }

  const base = `SELECT rs.id AS step_id, rs.approver_type, rs.step_no, pr.id, pr.code, pr.title, pr.total_amount, pr.company_id, pr.department_id, pr.requester_id,
                       pr.round, pr.accountant_id, COALESCE(p.level,0) AS requester_level, c.name AS company_name, u.full_name AS requester_name,
                       extract(epoch FROM now() - rs.activated_at)/3600 AS waiting_h
                  FROM request_steps rs JOIN payment_requests pr ON pr.id=rs.request_id AND pr.round=rs.round
                  JOIN users u ON u.id=pr.requester_id LEFT JOIN positions p ON p.id=u.position_id JOIN companies c ON c.id=pr.company_id
                 WHERE rs.status='pending' AND pr.status='pending' AND rs.activated_at IS NOT NULL`;

  // 1) Reminders to the people who must decide
  const due = await query<any>(`${base} AND rs.activated_at <= now() - ($1 || ' hours')::interval
      AND (rs.last_reminded_at IS NULL OR rs.last_reminded_at <= now() - ($2 || ' hours')::interval)`, [String(s.approvalHours), String(s.repeatHours)]);
  for (const r of due) {
    const total = (await query<any>(`SELECT count(*)::int AS n FROM request_steps WHERE request_id=$1 AND round=$2 AND status<>'skipped'`, [r.id, r.round]))[0].n;
    const idx = (await query<any>(`SELECT count(*)::int AS n FROM request_steps WHERE request_id=$1 AND round=$2 AND status<>'skipped' AND step_no<=$3`, [r.id, r.round, r.step_no]))[0].n;
    for (const uid of await approverIds(pool, r, r.approver_type)) {
      const quick = await createQuickLink(pool, { requestId: r.id, stepId: r.step_id, userId: uid });
      await enqueueEmail(pool, uid, 'sla_reminder', r.id, {
        code: r.code, title: r.title, requester: r.requester_name, amount: fmtVnd(r.total_amount), company: r.company_name,
        link: requestLink(r.id), step: `${idx} / ${total}`, waiting: fmtWait(r.waiting_h), quick_link: quick,
      });
    }
    await query('UPDATE request_steps SET last_reminded_at=now(), reminder_count=reminder_count+1 WHERE id=$1', [r.step_id]);
    result.reminders++;
  }

  // 2) Escalation to the next level when badly overdue
  const stuck = await query<any>(`${base} AND rs.activated_at <= now() - ($1 || ' hours')::interval
      AND (rs.escalated_at IS NULL OR rs.escalated_at <= now() - ($2 || ' hours')::interval)`, [String(s.escalateHours), String(s.repeatHours)]);
  for (const r of stuck) {
    const role = ESCALATE_TO[r.approver_type as ApproverType];
    if (!role) continue;
    const handlers = new Set(await approverIds(pool, r, r.approver_type));
    const targets = (await query<any>(`SELECT DISTINCT u.id FROM users u JOIN user_companies uc ON uc.user_id=u.id WHERE u.active AND uc.company_id=$1 AND uc.role=$2 AND u.id<>$3`, [r.company_id, role, r.requester_id]))
      .map((x) => x.id as number).filter((id) => !handlers.has(id));
    const label = TYPE_LABEL[r.approver_type as ApproverType];
    for (const uid of targets) {
      await enqueueEmail(pool, uid, 'sla_escalation', r.id, {
        code: r.code, title: r.title, requester: r.requester_name, amount: fmtVnd(r.total_amount), company: r.company_name,
        link: requestLink(r.id), stage: `${label.en} / ${label.vi}`, waiting: fmtWait(r.waiting_h),
      });
    }
    await query('UPDATE request_steps SET escalated_at=now() WHERE id=$1', [r.step_id]);
    result.escalations++;
  }

  // 3) Approved requests still waiting for payment
  const unpaid = await query<any>(
    `SELECT pr.id, pr.code, pr.title, pr.total_amount, pr.company_id, pr.accountant_id, c.name AS company_name, u.full_name AS requester_name,
            extract(epoch FROM now() - pr.approved_at)/3600 AS waiting_h
       FROM payment_requests pr JOIN companies c ON c.id=pr.company_id JOIN users u ON u.id=pr.requester_id
      WHERE pr.status='approved' AND pr.approved_at <= now() - ($1 || ' hours')::interval
        AND (pr.acc_reminded_at IS NULL OR pr.acc_reminded_at <= now() - ($2 || ' hours')::interval)`, [String(s.accountingHours), String(s.repeatHours)]);
  for (const r of unpaid) {
    const ids = r.accountant_id ? [r.accountant_id as number]
      : (await query<any>(`SELECT DISTINCT u.id FROM users u JOIN user_companies uc ON uc.user_id=u.id WHERE u.active AND uc.company_id=$1 AND uc.role IN ('accountant','chief_accountant')`, [r.company_id])).map((x) => x.id as number);
    for (const uid of ids) {
      await enqueueEmail(pool, uid, 'accounting_reminder', r.id, {
        code: r.code, title: r.title, requester: r.requester_name, amount: fmtVnd(r.total_amount), company: r.company_name, link: requestLink(r.id), waiting: fmtWait(r.waiting_h),
      });
    }
    await query('UPDATE payment_requests SET acc_reminded_at=now(), acc_reminder_count=acc_reminder_count+1 WHERE id=$1', [r.id]);
    result.accounting++;
  }
  return result;
}

export function startSlaWorker() {
  setInterval(() => runSla().catch(() => {}), 15 * 60_000).unref();
}
