import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { addDays, atLocal, localDate } from '@mam/shared';
import { family, pool, setup, uuid } from './helpers';

const { collectDueNotifications } = await import('../src/scheduler');

let app: FastifyInstance;
before(async () => (app = await setup()));
after(async () => {
  await app.close();
  await pool.end();
});

test('nhắc việc đúng giờ, không gửi lặp, bỏ qua việc đã làm / tắt nhắc', async () => {
  const { parent, caregiver, familyId, childId } = await family(app, true);
  const date = '2026-12-20';
  const mk = (time: string, over: Record<string, unknown> = {}) => ({ id: uuid(), family_id: familyId, child_id: childId, date, time, shift: 'morning', type: 'bottle', title: 'Bú bình', assignee_id: caregiver.userId, ...over });
  const due = mk('07:00');
  const doneTask = mk('07:00', { done_at: new Date().toISOString(), done_by: parent.userId });
  const later = mk('07:30');
  await parent.push(familyId, [due, doneTask, later].map((record) => ({ entity: 'care_tasks', record })));

  const at7 = atLocal(date, '07:00');
  const n1 = await collectDueNotifications(at7);
  assert.equal(n1.length, 1);
  assert.equal(n1[0].userId, caregiver.userId);
  assert.equal(n1[0].ref, due.id);
  assert.match(n1[0].title, /Đến giờ: Bú bình \(Bin\)/);
  assert.deepEqual(await collectDueNotifications(new Date(at7.getTime() + 60_000)), []);

  await caregiver.req('PUT', '/api/settings', { push_tasks: false, push_vaccines: true });
  assert.deepEqual(await collectDueNotifications(atLocal(date, '07:30')), []);
});

test('nhắc tiêm 3 ngày và 1 ngày trước, chỉ trong khung 08:00, chỉ Bố/Mẹ', async () => {
  const { parent, familyId, childId } = await family(app, true);
  const today = localDate();
  // Hẹn mũi phế cầu còn 3 ngày, mũi khác hẹn 5 ngày (không nhắc), một mũi đã tiêm
  const pcv = uuid();
  await parent.push(familyId, [
    { entity: 'child_vaccinations', record: { id: pcv, child_id: childId, name: 'Phế cầu — mũi 1', status: 'planned', due_date: addDays(today, 3) } },
    { entity: 'child_vaccinations', record: { id: uuid(), child_id: childId, name: 'Cúm', status: 'planned', due_date: addDays(today, 5) } },
    { entity: 'child_vaccinations', record: { id: uuid(), child_id: childId, name: 'Viêm gan B sơ sinh', status: 'done', given_at: '2026-10-01' } },
  ]);
  const at9 = await collectDueNotifications(atLocal(today, '09:00'));
  assert.equal(at9.filter((n) => n.kind === 'vaccine').length, 0);
  const at8 = (await collectDueNotifications(atLocal(today, '08:00'))).filter((n) => n.kind === 'vaccine' && n.ref.includes(childId));
  assert.equal(at8.length, 1);
  assert.ok(at8[0].ref.includes(pcv));
  assert.equal(at8[0].userId, parent.userId);
  assert.match(at8[0].body, /Phế cầu — mũi 1 — hẹn ngày .* \(còn 3 ngày\)/);
  assert.deepEqual((await collectDueNotifications(atLocal(today, '08:30'))).filter((n) => n.kind === 'vaccine' && n.ref.includes(childId)), []);
});

test('xuất dữ liệu: chỉ Bố/Mẹ; xoá gia đình cần nhập đúng tên', async () => {
  const { parent, caregiver, familyId } = await family(app, true);
  assert.equal((await caregiver.get(`/api/families/${familyId}/export`)).status, 403);
  const ex = await parent.get(`/api/families/${familyId}/export`);
  assert.equal(ex.status, 200);
  assert.equal(ex.body.children.length, 1);
  assert.equal(ex.body.members.length, 2);
  assert.equal((await parent.req('DELETE', `/api/families/${familyId}`, { confirmName: 'sai tên' })).status, 400);
  assert.equal((await parent.req('DELETE', `/api/families/${familyId}`, { confirmName: 'Nhà Lan' })).status, 200);
  assert.equal((await pool.query('SELECT count(*)::int n FROM children WHERE family_id=$1', [familyId])).rows[0].n, 0);
});
