import type { PoolClient } from 'pg';
import { enqueueEmail, fmtVnd, requestLink } from './mailer.js';
import { createQuickLink } from './quick.js';

export type ApproverType = 'dept_head' | 'branch_director' | 'chief_accountant' | 'finance_director' | 'ceo';
export const APPROVER_TYPES: ApproverType[] = ['dept_head', 'branch_director', 'chief_accountant', 'finance_director', 'ceo'];

export const TYPE_LABEL: Record<ApproverType, { en: string; vi: string }> = {
  dept_head: { en: 'Department head', vi: 'Trưởng phòng' },
  branch_director: { en: 'Branch director', vi: 'Giám đốc chi nhánh' },
  chief_accountant: { en: 'Chief accountant', vi: 'Kế toán trưởng' },
  finance_director: { en: 'Finance director', vi: 'Giám đốc Tài chính' },
  ceo: { en: 'CEO', vi: 'Tổng Giám đốc' },
};

type Db = Pick<PoolClient, 'query'>;
export class HttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface ReqCtx {
  id: number;
  company_id: number;
  department_id: number | null;
  requester_id: number;
  requester_level: number;
}

const ROLE_FOR: Partial<Record<ApproverType, string>> = {
  branch_director: 'branch_director',
  chief_accountant: 'chief_accountant',
  finance_director: 'finance_director',
  ceo: 'ceo',
};

/** Danh sách người có quyền duyệt một bước (chưa tính ủy quyền). Loại trừ người đề nghị. */
export async function poolFor(db: Db, type: ApproverType, ctx: Pick<ReqCtx, 'company_id' | 'department_id' | 'requester_id' | 'requester_level'>): Promise<number[]> {
  if (type === 'dept_head') {
    if (!ctx.department_id) return [];
    const rows = (await db.query(
      `SELECT u.id, p.level FROM users u
         JOIN positions p ON p.id=u.position_id
         JOIN user_companies uc ON uc.user_id=u.id AND uc.company_id=$1 AND uc.role='approver'
        WHERE u.active AND u.department_id=$2 AND u.id<>$3 AND p.level>$4`,
      [ctx.company_id, ctx.department_id, ctx.requester_id, ctx.requester_level],
    )).rows as { id: number; level: number }[];
    if (!rows.length) return [];
    const min = Math.min(...rows.map((r) => r.level));
    return rows.filter((r) => r.level === min).map((r) => r.id);
  }
  const rows = (await db.query(
    `SELECT DISTINCT u.id FROM users u JOIN user_companies uc ON uc.user_id=u.id
      WHERE u.active AND uc.company_id=$1 AND uc.role=$2 AND u.id<>$3`,
    [ctx.company_id, ROLE_FOR[type], ctx.requester_id],
  )).rows as { id: number }[];
  return rows.map((r) => r.id);
}

/** Người được ủy quyền (đang trong hiệu lực) của các người duyệt trong pool. */
export async function delegatesOf(db: Db, pool: number[]): Promise<{ delegate_id: number; delegator_id: number }[]> {
  if (!pool.length) return [];
  return (await db.query(
    `SELECT d.delegate_id, d.delegator_id FROM delegations d JOIN users u ON u.id=d.delegate_id
      WHERE d.active AND u.active AND d.delegator_id = ANY($1) AND CURRENT_DATE BETWEEN d.from_date AND d.to_date`,
    [pool],
  )).rows;
}

/** Người dùng có được phép xử lý bước này không (trực tiếp hoặc qua ủy quyền)? */
export async function eligibility(db: Db, userId: number, type: ApproverType, ctx: ReqCtx): Promise<{ ok: boolean; onBehalfOf: number | null }> {
  if (userId === ctx.requester_id) return { ok: false, onBehalfOf: null };
  const pool = await poolFor(db, type, ctx);
  if (pool.includes(userId)) return { ok: true, onBehalfOf: null };
  const del = (await delegatesOf(db, pool)).find((d) => d.delegate_id === userId);
  return del ? { ok: true, onBehalfOf: del.delegator_id } : { ok: false, onBehalfOf: null };
}

export async function loadCtx(db: Db, requestId: number): Promise<(ReqCtx & Record<string, any>) | null> {
  const r = (await db.query(
    `SELECT pr.*, COALESCE(p.level, 0) AS requester_level, c.name AS company_name
       FROM payment_requests pr JOIN users u ON u.id=pr.requester_id
       LEFT JOIN positions p ON p.id=u.position_id JOIN companies c ON c.id=pr.company_id
      WHERE pr.id=$1`, [requestId])).rows[0];
  return r ?? null;
}

const stepLabel = (t: ApproverType) => TYPE_LABEL[t].en;

/** Everyone who can act on a step: the pool plus active delegates. */
export async function approverIds(db: Db, ctx: ReqCtx & Record<string, any>, type: ApproverType): Promise<number[]> {
  const pool = await poolFor(db, type, ctx);
  return [...new Set<number>([...pool, ...(await delegatesOf(db, pool)).map((d) => d.delegate_id)])];
}

async function notifyPool(db: Db, ctx: ReqCtx & Record<string, any>, type: ApproverType, stepNo: number, total: number, requesterName: string, stepId: number) {
  for (const uid of await approverIds(db, ctx, type)) {
    const quick = await createQuickLink(db, { requestId: ctx.id, stepId, userId: uid });
    await enqueueEmail(db, uid, 'approval_request', ctx.id, {
      code: ctx.code, title: ctx.title, requester: requesterName, amount: fmtVnd(ctx.total_amount),
      company: ctx.company_name, link: requestLink(ctx.id), step: `${stepNo} / ${total}`, quick_link: quick,
    });
  }
}

/** Dựng luồng duyệt theo chức danh người đề nghị và kích hoạt bước đầu. Gọi sau khi phiếu đã chuyển 'pending'. */
export async function startWorkflow(db: Db, requestId: number) {
  const ctx = await loadCtx(db, requestId);
  if (!ctx) throw new HttpError(404, 'Request not found');
  const user = (await db.query('SELECT full_name, position_id FROM users WHERE id=$1', [ctx.requester_id])).rows[0];
  if (!user.position_id) throw new HttpError(400, 'Your account has no job title. Please contact an administrator.');
  const chain = (await db.query('SELECT step_no, approver_type FROM approval_chain_steps WHERE position_id=$1 ORDER BY step_no', [user.position_id])).rows as { step_no: number; approver_type: ApproverType }[];
  if (!chain.length) throw new HttpError(400, 'No approval chain is configured for your job title. Please contact an administrator.');

  const plan: { step_no: number; type: ApproverType; skip: boolean }[] = [];
  for (const s of chain) {
    const pool = await poolFor(db, s.approver_type, ctx);
    if (!pool.length && s.approver_type !== 'dept_head') {
      throw new HttpError(400, `No approver found for step: ${stepLabel(s.approver_type)}`);
    }
    plan.push({ step_no: s.step_no, type: s.approver_type, skip: !pool.length });
  }
  const active = plan.filter((p) => !p.skip);
  if (!active.length) throw new HttpError(400, `No approver found for step: ${stepLabel(plan[0].type)}`);

  await db.query('DELETE FROM request_steps WHERE request_id=$1 AND round=$2', [requestId, ctx.round]);
  for (const p of plan) {
    const first = p === active[0];
    await db.query(
      `INSERT INTO request_steps (request_id, round, step_no, approver_type, status, activated_at)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [requestId, ctx.round, p.step_no, p.type, p.skip ? 'skipped' : first ? 'pending' : 'waiting', first ? new Date() : null],
    );
  }
  await db.query('UPDATE payment_requests SET current_step=$2 WHERE id=$1', [requestId, active[0].step_no]);
  const firstId = (await db.query(`SELECT id FROM request_steps WHERE request_id=$1 AND round=$2 AND status='pending' ORDER BY step_no LIMIT 1`, [requestId, ctx.round])).rows[0].id;
  await notifyPool(db, ctx, active[0].type, 1, active.length, user.full_name, firstId);
}

export type Decision = 'approve' | 'return' | 'reject';

/** Áp dụng quyết định lên bước đang chờ. Nếu `actorId` có kèm `checkEligibility` thì kiểm tra quyền. */
export async function decide(db: Db, requestId: number, actorId: number, action: Decision, note: string | null, checkEligibility = true) {
  const ctx = await loadCtx(db, requestId);
  if (!ctx || ctx.status !== 'pending') throw new HttpError(409, 'This request is not awaiting your approval');
  const step = (await db.query(
    `SELECT * FROM request_steps WHERE request_id=$1 AND round=$2 AND status='pending' ORDER BY step_no LIMIT 1`, [requestId, ctx.round])).rows[0];
  if (!step) throw new HttpError(409, 'This request is not awaiting your approval');

  let onBehalf: number | null = null;
  if (checkEligibility) {
    if (actorId === ctx.requester_id) throw new HttpError(403, 'You cannot approve your own request');
    const el = await eligibility(db, actorId, step.approver_type, ctx);
    if (!el.ok) throw new HttpError(403, 'This request is not awaiting your approval');
    onBehalf = el.onBehalfOf;
  }
  const actor = (await db.query('SELECT full_name FROM users WHERE id=$1', [actorId])).rows[0];
  const actorName = actor.full_name.replace(/\s*\(.*\)/, '');
  const status = action === 'approve' ? 'approved' : action === 'return' ? 'returned' : 'rejected';

  await db.query(
    `UPDATE request_steps SET status=$3, acted_by=$4, on_behalf_of=$5, acted_at=now(), note=$6 WHERE request_id=$1 AND id=$2`,
    [requestId, step.id, status, actorId, onBehalf, note],
  );
  // Any quick-approve links for this step die as soon as it is decided (by whatever route)
  await db.query('UPDATE quick_tokens SET used_at=now() WHERE step_id=$1 AND used_at IS NULL', [step.id]);

  const total = (await db.query(`SELECT count(*)::int AS n FROM request_steps WHERE request_id=$1 AND round=$2 AND status<>'skipped'`, [requestId, ctx.round])).rows[0].n;
  const base = { code: ctx.code, title: ctx.title, amount: fmtVnd(ctx.total_amount), company: ctx.company_name, link: requestLink(requestId), actor: actorName, note: note ?? '—' };
  const reqUser = (await db.query('SELECT full_name FROM users WHERE id=$1', [ctx.requester_id])).rows[0].full_name;

  if (action === 'approve') {
    const next = (await db.query(`SELECT * FROM request_steps WHERE request_id=$1 AND round=$2 AND status='waiting' ORDER BY step_no LIMIT 1`, [requestId, ctx.round])).rows[0];
    if (next) {
      await db.query(`UPDATE request_steps SET status='pending', activated_at=now() WHERE id=$1`, [next.id]);
      await db.query(`UPDATE payment_requests SET current_step=$2, updated_at=now() WHERE id=$1`, [requestId, next.step_no]);
      await db.query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, step, round, note) VALUES ($1,$2,'approved','pending','pending',$3,$4,$5)`, [requestId, actorId, step.step_no, ctx.round, note]);
      const idx = (await db.query(`SELECT count(*)::int AS n FROM request_steps WHERE request_id=$1 AND round=$2 AND status<>'skipped' AND step_no<=$3`, [requestId, ctx.round, next.step_no])).rows[0].n;
      await notifyPool(db, ctx, next.approver_type, idx, total, reqUser, next.id);
    } else {
      await db.query(`UPDATE payment_requests SET status='approved', current_step=0, approved_at=now(), updated_at=now() WHERE id=$1`, [requestId]);
      await db.query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, step, round, note) VALUES ($1,$2,'approved','pending','approved',$3,$4,$5)`, [requestId, actorId, step.step_no, ctx.round, note]);
      await enqueueEmail(db, ctx.requester_id, 'request_approved', requestId, { ...base, requester: reqUser });
      await notifyAccounting(db, ctx, reqUser);
    }
    return { result: next ? 'next' : 'approved' };
  }

  await db.query(`UPDATE payment_requests SET status=$2, current_step=0, updated_at=now() WHERE id=$1`, [requestId, status]);
  await db.query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, step, round, note) VALUES ($1,$2,$3,'pending',$4,$5,$6,$7)`, [requestId, actorId, status, status, step.step_no, ctx.round, note]);
  await enqueueEmail(db, ctx.requester_id, action === 'return' ? 'request_returned' : 'request_rejected', requestId, { ...base, requester: reqUser });
  return { result: status };
}

/** Thông báo cho kế toán: người được chọn, nếu không có thì toàn bộ kế toán + kế toán trưởng của chi nhánh. */
export async function notifyAccounting(db: Db, ctx: ReqCtx & Record<string, any>, requesterName: string) {
  let ids: number[];
  if (ctx.accountant_id) ids = [ctx.accountant_id];
  else {
    ids = (await db.query(
      `SELECT DISTINCT u.id FROM users u JOIN user_companies uc ON uc.user_id=u.id
        WHERE u.active AND uc.company_id=$1 AND uc.role IN ('accountant','chief_accountant')`, [ctx.company_id])).rows.map((r) => r.id);
  }
  for (const uid of ids) {
    await enqueueEmail(db, uid, 'request_to_accounting', ctx.id, {
      code: ctx.code, title: ctx.title, requester: requesterName, amount: fmtVnd(ctx.total_amount), company: ctx.company_name, link: requestLink(ctx.id),
    });
  }
}
