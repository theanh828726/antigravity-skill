import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { can, canEditLog, ENTITIES, expandTemplates, localDate, shiftOf, SyncPushSchema, type EntityName, type Role } from '@mam/shared';
import { parse } from './authRoutes';
import { one, pool, query, type Db } from './db';
import { zodMessage } from './errors';
import { bus } from './events';
import { listMembers } from './familyRoutes';
import { requireMember } from './permissions';
import { requireUser } from './session';

/** Cột được ghi (ngoài id, created_by, updated_at) */
const COLS: Record<EntityName, string[]> = {
  children: ['family_id', 'name', 'birth_date', 'sex', 'birth_weight_g', 'birth_length_mm', 'blood_type', 'allergies', 'color', 'deleted_at'],
  care_logs: ['family_id', 'child_id', 'type', 'started_at', 'ended_at', 'data', 'note', 'deleted_at'],
  task_templates: ['family_id', 'child_id', 'type', 'title', 'time_of_day', 'assignee_id', 'repeat', 'active', 'start_date', 'deleted_at'],
  care_tasks: ['family_id', 'child_id', 'date', 'time', 'shift', 'type', 'title', 'assignee_id', 'template_id', 'done_at', 'done_by', 'log_id', 'note', 'deleted_at'],
  child_vaccinations: ['family_id', 'child_id', 'name', 'due_date', 'status', 'given_at', 'vaccine_brand', 'lot_no', 'place', 'reaction', 'note', 'deleted_at'],
};
const JSON_COLS = new Set(['data', 'reaction']);
/** Người chăm chỉ được đổi done_at, done_by, log_id: các trường còn lại phải giữ nguyên */
const TASK_COMPARE = ['child_id', 'date', 'time', 'type', 'title', 'assignee_id', 'template_id', 'note'];

export interface Rejected {
  id: string | null;
  entity: EntityName;
  code: 'invalid' | 'forbidden' | 'conflict';
  message_vi: string;
}
class Reject extends Error {
  constructor(public code: Rejected['code'], msg: string) {
    super(msg);
  }
}

/** Sinh việc lặp lại cho 7 ngày tới (id ổn định nên chạy lại không trùng) */
export async function ensureTasks(familyId: string, db: Db = pool, today = localDate()) {
  const templates = await query(
    `SELECT id, family_id, child_id, type, title, time_of_day, assignee_id, repeat, active, start_date, deleted_at, created_by
       FROM task_templates WHERE family_id=$1 AND active AND repeat='daily' AND deleted_at IS NULL`,
    [familyId],
    db,
  );
  if (!templates.length) return 0;
  const owner = new Map(templates.map((t) => [t.id, t.created_by]));
  let n = 0;
  for (const d of expandTemplates(templates, today, 7)) {
    const r = await db.query(
      `INSERT INTO care_tasks(id, family_id, child_id, date, time, shift, type, title, assignee_id, template_id, created_by)
       SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11 WHERE EXISTS (SELECT 1 FROM children WHERE id=$3 AND deleted_at IS NULL)
       ON CONFLICT (id) DO NOTHING`,
      [d.id, d.family_id, d.child_id, d.date, d.time, d.shift, d.type, d.title, d.assignee_id, d.template_id, owner.get(d.template_id!)],
    );
    n += r.rowCount ?? 0;
  }
  return n;
}

/** Áp dụng thay đổi của mẫu cho các việc chưa làm từ hôm nay trở đi */
async function applyTemplate(db: Db, t: any) {
  const today = localDate();
  if (t.deleted_at || !t.active || t.repeat !== 'daily') {
    await db.query(`UPDATE care_tasks SET deleted_at=now(), updated_at=now() WHERE template_id=$1 AND date >= $2 AND done_at IS NULL AND deleted_at IS NULL`, [t.id, today]);
    return;
  }
  await db.query(
    `UPDATE care_tasks SET child_id=$3, type=$4, title=$5, time=$6, shift=$7, assignee_id=$8, updated_at=now()
      WHERE template_id=$1 AND date >= $2 AND done_at IS NULL AND deleted_at IS NULL`,
    [t.id, today, t.child_id, t.type, t.title, t.time_of_day, shiftOf(t.time_of_day), t.assignee_id],
  );
}

const same = (a: unknown, b: unknown) => (a ?? null) === (b ?? null);

async function applyChange(db: Db, userId: number, role: Role, familyId: string, entity: EntityName, raw: Record<string, unknown>) {
  const parsed = (ENTITIES[entity] as z.ZodType).safeParse(raw);
  if (!parsed.success) throw new Reject('invalid', zodMessage(parsed.error));
  const rec: any = { ...(parsed.data as Record<string, unknown>) };
  if ('family_id' in rec && rec.family_id !== familyId) throw new Reject('forbidden', 'Dữ liệu không thuộc gia đình này');
  rec.family_id = familyId;
  if (entity === 'care_tasks') rec.shift = shiftOf(rec.time);

  if (entity !== 'children') {
    const child = await one('SELECT family_id FROM children WHERE id=$1', [rec.child_id], db);
    if (!child || child.family_id !== familyId) throw new Reject('forbidden', 'Bé không thuộc gia đình này');
  }
  if (rec.assignee_id != null) {
    const m = await one('SELECT 1 FROM family_members WHERE family_id=$1 AND user_id=$2', [familyId, rec.assignee_id], db);
    if (!m) throw new Reject('invalid', 'Người được giao việc không thuộc gia đình');
  }

  const existing = await one(`SELECT * FROM ${entity} WHERE id=$1 FOR UPDATE`, [rec.id], db);
  if (existing && existing.family_id !== familyId) throw new Reject('forbidden', 'Dữ liệu không thuộc gia đình này');

  switch (entity) {
    case 'children':
      if (!can(role, 'manageChildren')) throw new Reject('forbidden', 'Chỉ Bố/Mẹ được thêm hoặc sửa thông tin bé');
      break;
    case 'care_logs':
      if (existing && !canEditLog(role, userId, existing)) throw new Reject('forbidden', 'Bạn chỉ sửa được bản ghi do mình tạo');
      break;
    case 'task_templates':
      if (!can(role, 'manageTasks')) throw new Reject('forbidden', 'Chỉ Bố/Mẹ được tạo hoặc giao việc');
      break;
    case 'care_tasks':
      if (!can(role, 'manageTasks')) {
        if (!existing) throw new Reject('forbidden', 'Chỉ Bố/Mẹ được tạo hoặc giao việc');
        const changed = TASK_COMPARE.filter((k) => !same(existing[k], rec[k]));
        if (changed.length || !!existing.deleted_at !== !!rec.deleted_at) throw new Reject('forbidden', 'Bạn chỉ có thể đánh dấu việc đã làm');
        if (rec.done_by != null && rec.done_by !== userId) throw new Reject('forbidden', 'Chỉ ghi nhận việc do chính bạn làm');
      }
      break;
    case 'child_vaccinations':
      if (!can(role, 'editVaccines')) throw new Reject('forbidden', 'Chỉ Bố/Mẹ được ghi lịch tiêm');
      break;
  }

  const cols = COLS[entity];
  const values = cols.map((k) => (JSON_COLS.has(k) && rec[k] != null ? JSON.stringify(rec[k]) : (rec[k] ?? null)));
  const ph = cols.map((_, i) => `$${i + 2}`).join(',');
  const set = cols.map((k) => `${k}=EXCLUDED.${k}`).join(',');
  try {
    await db.query(
      `INSERT INTO ${entity}(id, ${cols.join(',')}, created_by, updated_at) VALUES ($1, ${ph}, $${cols.length + 2}, now())
       ON CONFLICT (id) DO UPDATE SET ${set}, updated_at=now()`,
      [rec.id, ...values, userId],
    );
  } catch (e: any) {
    if (e.code === '23505') throw new Reject('conflict', 'Dữ liệu bị trùng, hãy tải lại và thử lại');
    throw e;
  }
  if (entity === 'task_templates') {
    await applyTemplate(db, rec);
    await ensureTasks(familyId, db);
  }
}

const PullQuery = z.object({ familyId: z.uuid('Thiếu familyId'), since: z.iso.datetime({ offset: true }).optional() });

export async function syncRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireUser);

  app.post('/api/sync/push', { bodyLimit: 2 * 1024 * 1024 }, async (req) => {
    const b = parse(SyncPushSchema, req.body);
    const userId = req.user!.id;
    const role = await requireMember(userId, b.familyId);
    const applied: string[] = [];
    const rejected: Rejected[] = [];
    for (const ch of b.changes) {
      const id = typeof ch.record.id === 'string' ? ch.record.id : null;
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        await applyChange(c, userId, role, b.familyId, ch.entity, ch.record);
        await c.query('COMMIT');
        if (id) applied.push(id);
      } catch (e) {
        await c.query('ROLLBACK');
        if (e instanceof Reject) rejected.push({ id, entity: ch.entity, code: e.code, message_vi: e.message });
        else throw e;
      } finally {
        c.release();
      }
    }
    if (applied.length) bus.emit(b.familyId);
    return { applied, rejected };
  });

  app.get('/api/sync/pull', async (req) => {
    const q = parse(PullQuery, req.query);
    await requireMember(req.user!.id, q.familyId);
    await ensureTasks(q.familyId);
    const { now } = (await one<{ now: string }>('SELECT now() AS now'))!;
    const since = q.since ?? null;
    const out: Record<string, unknown> = { now, full: !since };
    for (const entity of Object.keys(COLS) as EntityName[]) {
      out[entity] = await query(
        `SELECT * FROM ${entity} WHERE family_id=$1 AND (
           ($2::timestamptz IS NULL AND deleted_at IS NULL) OR updated_at > $2::timestamptz - interval '5 seconds')
         ORDER BY updated_at`,
        [q.familyId, since],
      );
    }
    out.members = await listMembers(q.familyId);
    out.family = await one('SELECT id, name FROM families WHERE id=$1', [q.familyId]);
    return out;
  });
}
