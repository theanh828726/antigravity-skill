import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { family, pool, register, setup } from './helpers';

let app: FastifyInstance;
before(async () => (app = await setup()));
after(async () => {
  await app.close();
  await pool.end();
});

test('tạo gia đình → mời người chăm → chấp nhận → 2 thành viên, màu khác nhau', async () => {
  const { parent, familyId } = await family(app);
  const inv = await parent.post(`/api/families/${familyId}/invites`, { role: 'caregiver' });
  assert.equal(inv.status, 200);
  assert.match(inv.body.url, /\/moi\//);
  const b = await register(app, 'Bà nội');
  const info = await b.get(`/api/invites/${inv.body.token}`);
  assert.deepEqual({ name: info.body.familyName, role: info.body.role, valid: info.body.valid }, { name: 'Nhà Lan', role: 'caregiver', valid: true });
  assert.equal((await b.post(`/api/invites/${inv.body.token}/accept`)).status, 200);
  const members = (await parent.get(`/api/families/${familyId}/members`)).body;
  assert.equal(members.length, 2);
  assert.equal(members[1].role, 'caregiver');
  assert.notEqual(members[0].color, members[1].color);
  const me = await b.get('/api/me');
  assert.equal(me.body.families[0].role, 'caregiver');
});

test('lời mời đã dùng → 410; hết hạn → 410', async () => {
  const { parent, familyId } = await family(app);
  const inv = await parent.post(`/api/families/${familyId}/invites`, { role: 'parent' });
  await (await register(app)).post(`/api/invites/${inv.body.token}/accept`);
  const late = await (await register(app)).post(`/api/invites/${inv.body.token}/accept`);
  assert.equal(late.status, 410);
  assert.equal(late.body.code, 'invite_expired');
  const inv2 = await parent.post(`/api/families/${familyId}/invites`, { role: 'parent' });
  await pool.query(`UPDATE invites SET expires_at = now() - interval '1 minute' WHERE used_at IS NULL`);
  assert.equal((await (await register(app)).post(`/api/invites/${inv2.body.token}/accept`)).status, 410);
});

test('người chăm không tạo được lời mời, không đổi vai trò người khác', async () => {
  const { caregiver, parent, familyId } = await family(app, true);
  assert.equal((await caregiver.post(`/api/families/${familyId}/invites`, { role: 'parent' })).status, 403);
  assert.equal((await caregiver.req('PATCH', `/api/families/${familyId}/members/${parent.userId}`, { role: 'caregiver' })).status, 403);
  // tự đổi tên gọi của mình thì được
  const r = await caregiver.req('PATCH', `/api/families/${familyId}/members/${caregiver.userId}`, { nickname: 'Bà nội' });
  assert.equal(r.status, 200);
  assert.equal(r.body.find((m: any) => m.user_id === caregiver.userId).nickname, 'Bà nội');
});

test('không xoá / hạ vai trò Bố/Mẹ cuối cùng', async () => {
  const { parent, familyId } = await family(app, true);
  const d = await parent.req('DELETE', `/api/families/${familyId}/members/${parent.userId}`);
  assert.equal(d.status, 400);
  assert.equal(d.body.code, 'last_parent');
  assert.equal((await parent.req('PATCH', `/api/families/${familyId}/members/${parent.userId}`, { role: 'caregiver' })).status, 400);
});

test('xoá người chăm → việc đang giao chuyển về chưa giao', async () => {
  const { parent, caregiver, familyId, childId } = await family(app, true);
  const taskId = crypto.randomUUID();
  await parent.push(familyId, [{ entity: 'care_tasks', record: { id: taskId, family_id: familyId, child_id: childId, date: '2026-12-16', time: '09:00', shift: 'morning', type: 'tummy', title: 'Nằm sấp', assignee_id: caregiver.userId } }]);
  assert.equal((await parent.req('DELETE', `/api/families/${familyId}/members/${caregiver.userId}`)).status, 200);
  const t = (await pool.query('SELECT assignee_id FROM care_tasks WHERE id=$1', [taskId])).rows[0];
  assert.equal(t.assignee_id, null);
  assert.equal((await caregiver.get(`/api/sync/pull?familyId=${familyId}`)).status, 403);
});
