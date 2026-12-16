import { buildVaccinePlan, daysBetween, localDate, localTime, SHIFT_LABEL, shiftOf, type ChildVaccination } from '@mam/shared';
import { pool, query } from './db';
import { sendToUser, type PushPayload } from './push';
import { ensureTasks } from './syncRoutes';

export interface Notice extends PushPayload {
  userId: number;
  kind: 'task' | 'vaccine';
  ref: string;
}

/** Ghi nhận đã gửi; trả về false nếu đã gửi trước đó (chống gửi trùng) */
async function claim(userId: number, kind: string, ref: string) {
  const r = await pool.query('INSERT INTO notifications_sent(user_id, kind, ref) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [userId, kind, ref]);
  return (r.rowCount ?? 0) > 0;
}

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Cửa sổ quét việc: 5 phút gần nhất (bù khi lỡ một nhịp) */
const TASK_WINDOW_MIN = 5;
const VACCINE_HOUR = '08';
const VACCINE_DAYS_BEFORE = [3, 1];

/** Thông báo đến hạn tại thời điểm `now`; đã đánh dấu gửi nên gọi lại không lặp */
export async function collectDueNotifications(now: Date = new Date()): Promise<Notice[]> {
  const out: Notice[] = [];
  const today = localDate(now);
  const to = localTime(now);
  const fromDate = new Date(now.getTime() - TASK_WINDOW_MIN * 60_000);
  const from = localDate(fromDate) === today ? localTime(fromDate) : '00:00';

  const tasks = await query(
    `SELECT t.id, t.title, t.time, t.assignee_id, c.name AS child_name FROM care_tasks t
       JOIN children c ON c.id=t.child_id
       JOIN family_members m ON m.family_id=t.family_id AND m.user_id=t.assignee_id
       LEFT JOIN user_settings s ON s.user_id=t.assignee_id
      WHERE t.date=$1 AND t.time > $2 AND t.time <= $3 AND t.done_at IS NULL AND t.deleted_at IS NULL
        AND c.deleted_at IS NULL AND COALESCE(s.push_tasks, true)`,
    [today, from, to],
  );
  for (const t of tasks) {
    if (!(await claim(t.assignee_id, 'task', t.id))) continue;
    out.push({
      userId: t.assignee_id, kind: 'task', ref: t.id, tag: `task-${t.id}`, url: '/cung-cham',
      title: `Đến giờ: ${t.title} (${t.child_name})`,
      body: `${t.time} · Ca ${SHIFT_LABEL[shiftOf(t.time)]} — bạn phụ trách việc này`,
    });
  }

  if (to.slice(0, 2) === VACCINE_HOUR) {
    const children = await query(`SELECT id, family_id, name, birth_date FROM children WHERE deleted_at IS NULL`);
    for (const c of children) {
      const records = await query<ChildVaccination>('SELECT * FROM child_vaccinations WHERE child_id=$1', [c.id]);
      const plan = buildVaccinePlan(c.birth_date, records, today);
      const soon = plan.filter((i) => i.status !== 'done' && i.status !== 'skipped' && VACCINE_DAYS_BEFORE.includes(daysBetween(today, i.dueDate)));
      if (!soon.length) continue;
      const parents = await query<{ user_id: number }>(
        `SELECT m.user_id FROM family_members m LEFT JOIN user_settings s ON s.user_id=m.user_id
          WHERE m.family_id=$1 AND m.role='parent' AND COALESCE(s.push_vaccines, true)`,
        [c.family_id],
      );
      for (const item of soon) {
        const left = daysBetween(today, item.dueDate);
        const ref = `${c.id}:${item.key}:${item.dueDate}:${left}`;
        for (const p of parents) {
          if (!(await claim(p.user_id, 'vaccine', ref))) continue;
          out.push({
            userId: p.user_id, kind: 'vaccine', ref, tag: `vaccine-${c.id}-${item.key}`, url: '/tiem-chung',
            title: `Sắp đến lịch tiêm của ${c.name}`,
            body: `${item.title} — ngày ${ddmm(item.dueDate)} (còn ${left} ngày)`,
          });
        }
      }
    }
  }
  return out;
}

/** Sinh việc lặp lại cho mọi gia đình */
export async function ensureAllTasks() {
  const fams = await query<{ family_id: string }>(`SELECT DISTINCT family_id FROM task_templates WHERE active AND deleted_at IS NULL`);
  for (const f of fams) await ensureTasks(f.family_id);
}

/** Dọn bản ghi chống trùng cũ hơn 30 ngày */
async function cleanup() {
  await query(`DELETE FROM notifications_sent WHERE sent_at < now() - interval '30 days'`);
  await query(`DELETE FROM sessions WHERE expires_at < now()`);
  await query(`DELETE FROM invites WHERE expires_at < now() - interval '30 days'`);
}

let lastHourly = '';
export function startScheduler() {
  const tick = async () => {
    try {
      const now = new Date();
      for (const n of await collectDueNotifications(now)) await sendToUser(n.userId, n);
      const hour = `${localDate(now)} ${localTime(now).slice(0, 2)}`;
      if (hour !== lastHourly) {
        lastHourly = hour;
        await ensureAllTasks();
        await cleanup();
      }
    } catch (e) {
      console.error('Lỗi bộ lập lịch', e);
    }
  };
  void tick();
  return setInterval(tick, 60_000);
}

