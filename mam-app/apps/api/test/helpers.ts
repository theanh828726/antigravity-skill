import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgres://mam:mam_dev@localhost:5432/mam_test';
process.env.SCHEDULER = 'off';
process.env.WEB_URL = 'http://localhost:5174';

const { buildApp } = await import('../src/app');
const { pool } = await import('../src/db');
const { runMigrations } = await import('../src/migrations');
const { resetLoginThrottle } = await import('../src/security');
export { pool };

export async function setup(): Promise<FastifyInstance> {
  await runMigrations(pool, () => {});
  await pool.query(`TRUNCATE users, sessions, families, family_members, invites, children, care_logs, task_templates, care_tasks,
    child_vaccinations, user_settings, push_subscriptions, notifications_sent RESTART IDENTITY CASCADE`);
  resetLoginThrottle();
  return buildApp();
}

export class Client {
  cookie = '';
  userId = 0;
  constructor(private app: FastifyInstance) {}
  async req(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, body?: unknown) {
    const res = await this.app.inject({
      method, url,
      headers: { ...(this.cookie ? { cookie: this.cookie } : {}), ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      payload: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers['set-cookie'];
    for (const c of ([] as string[]).concat(set ?? [])) {
      const [kv] = c.split(';');
      this.cookie = kv.endsWith('=') ? '' : kv;
    }
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
  }
  get = (u: string) => this.req('GET', u);
  post = (u: string, b: unknown = {}) => this.req('POST', u, b);
  push(familyId: string, changes: { entity: string; record: Record<string, unknown> }[]) {
    return this.post('/api/sync/push', { familyId, changes });
  }
}

let seq = 0;
export async function register(app: FastifyInstance, name = 'Người dùng') {
  const c = new Client(app);
  const r = await c.post('/api/auth/register', { email: `u${++seq}-${Date.now()}@mam.test`, name, password: 'matkhau123' });
  if (r.status !== 200) throw new Error(JSON.stringify(r.body));
  c.userId = r.body.user.id;
  return c;
}

export const uuid = () => randomUUID();

/** Bố/Mẹ + gia đình + 1 bé; tuỳ chọn thêm người chăm qua lời mời */
export async function family(app: FastifyInstance, withCaregiver = false) {
  const parent = await register(app, 'Mẹ Lan');
  const familyId = uuid();
  await parent.post('/api/families', { id: familyId, name: 'Nhà Lan' });
  const childId = uuid();
  const r = await parent.push(familyId, [{ entity: 'children', record: { id: childId, family_id: familyId, name: 'Bin', birth_date: '2026-10-01', sex: 'male' } }]);
  if (r.body.applied.length !== 1) throw new Error(JSON.stringify(r.body));
  let caregiver: Client | null = null;
  if (withCaregiver) {
    caregiver = await register(app, 'Bà nội');
    const inv = await parent.post(`/api/families/${familyId}/invites`, { role: 'caregiver' });
    await caregiver.post(`/api/invites/${inv.body.token}/accept`);
  }
  return { parent, caregiver: caregiver!, familyId, childId };
}

export const bottle = (childId: string, over: Record<string, unknown> = {}) => ({
  id: uuid(), child_id: childId, type: 'bottle', started_at: '2026-12-16T07:00:00+07:00', data: { ml: 120, milk: 'formula' }, ...over,
});
