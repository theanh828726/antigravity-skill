import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { localDate } from '@mam/shared';
import { bottle, family, pool, register, setup, uuid } from './helpers';

let app: FastifyInstance;
before(async () => (app = await setup()));
after(async () => {
  await app.close();
  await pool.end();
});

test('đẩy cùng một id 2 lần → chỉ 1 dòng (gửi lại khi mất mạng không trùng)', async () => {
  const { parent, familyId, childId } = await family(app);
  const rec = bottle(childId);
  await parent.push(familyId, [{ entity: 'care_logs', record: rec }]);
  const r = await parent.push(familyId, [{ entity: 'care_logs', record: { ...rec, data: { ml: 150, milk: 'formula' } } }]);
  assert.deepEqual(r.body.applied, [rec.id]);
  const rows = (await pool.query('SELECT data, created_by FROM care_logs WHERE id=$1', [rec.id])).rows;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].data.ml, 150);
  assert.equal(rows[0].created_by, parent.userId);
});

test('pull lần đầu đủ dữ liệu; pull theo since chỉ trả thay đổi mới (kể cả bản ghi đã xoá)', async () => {
  const { parent, familyId, childId } = await family(app);
  const a = bottle(childId);
  await parent.push(familyId, [{ entity: 'care_logs', record: a }]);
  const first = (await parent.get(`/api/sync/pull?familyId=${familyId}`)).body;
  assert.equal(first.full, true);
  assert.equal(first.children.length, 1);
  assert.equal(first.care_logs.length, 1);
  assert.equal(first.members.length, 1);
  assert.equal(first.care_logs[0].started_at, '2026-12-16T00:00:00.000Z');
  await pool.query(`UPDATE care_logs SET updated_at = now() - interval '1 hour'`);
  await pool.query(`UPDATE children SET updated_at = now() - interval '1 hour'`);
  const since = new Date().toISOString();
  const b = bottle(childId);
  await parent.push(familyId, [{ entity: 'care_logs', record: b }, { entity: 'care_logs', record: { ...a, deleted_at: new Date().toISOString() } }]);
  const next = (await parent.get(`/api/sync/pull?familyId=${familyId}&since=${encodeURIComponent(since)}`)).body;
  assert.equal(next.full, false);
  assert.deepEqual(next.care_logs.map((l: any) => l.id).sort(), [a.id, b.id].sort());
  assert.ok(next.care_logs.find((l: any) => l.id === a.id).deleted_at);
  assert.equal(next.children.length, 0);
});

test('dữ liệu sai bị từ chối với thông báo tiếng Việt, bản ghi hợp lệ cùng lô vẫn được lưu', async () => {
  const { parent, familyId, childId } = await family(app);
  const good = bottle(childId);
  const bad = bottle(childId, { data: { ml: -5, milk: 'formula' } });
  const r = await parent.push(familyId, [{ entity: 'care_logs', record: bad }, { entity: 'care_logs', record: good }]);
  assert.deepEqual(r.body.applied, [good.id]);
  assert.equal(r.body.rejected[0].code, 'invalid');
  assert.equal(r.body.rejected[0].message_vi, 'Số ml phải lớn hơn 0');
});

test('người ngoài gia đình → 403; bé của gia đình khác → bị từ chối', async () => {
  const A = await family(app);
  const B = await family(app);
  const stranger = await register(app);
  assert.equal((await stranger.push(A.familyId, [{ entity: 'care_logs', record: bottle(A.childId) }])).status, 403);
  const r = await A.parent.push(A.familyId, [{ entity: 'care_logs', record: bottle(B.childId) }]);
  assert.equal(r.body.rejected[0].code, 'forbidden');
  // ghi đè id của gia đình khác
  const own = bottle(B.childId);
  await B.parent.push(B.familyId, [{ entity: 'care_logs', record: own }]);
  const hijack = await A.parent.push(A.familyId, [{ entity: 'care_logs', record: { ...own, child_id: A.childId } }]);
  assert.equal(hijack.body.rejected[0].code, 'forbidden');
});

test('ma trận quyền (spec mục 5)', async () => {
  const { parent, caregiver, familyId, childId } = await family(app, true);
  // log: người chăm sửa log của mình được, của người khác thì không; Bố/Mẹ sửa mọi log
  const mine = bottle(childId);
  const parents = bottle(childId);
  assert.deepEqual((await caregiver.push(familyId, [{ entity: 'care_logs', record: mine }])).body.applied, [mine.id]);
  await parent.push(familyId, [{ entity: 'care_logs', record: parents }]);
  assert.deepEqual((await caregiver.push(familyId, [{ entity: 'care_logs', record: { ...mine, note: 'bé bú ngoan' } }])).body.applied, [mine.id]);
  assert.equal((await caregiver.push(familyId, [{ entity: 'care_logs', record: { ...parents, deleted_at: new Date().toISOString() } }])).body.rejected[0].code, 'forbidden');
  assert.deepEqual((await parent.push(familyId, [{ entity: 'care_logs', record: { ...mine, note: 'Mẹ sửa' } }])).body.applied, [mine.id]);

  // việc: người chăm không tạo, không sửa nội dung; chỉ đánh dấu đã làm cho chính mình
  const task = { id: uuid(), family_id: familyId, child_id: childId, date: '2026-12-16', time: '07:00', shift: 'morning', type: 'bottle', title: 'Bú bình', assignee_id: caregiver.userId };
  assert.equal((await caregiver.push(familyId, [{ entity: 'care_tasks', record: { ...task, id: uuid() } }])).body.rejected[0].code, 'forbidden');
  await parent.push(familyId, [{ entity: 'care_tasks', record: task }]);
  assert.equal((await caregiver.push(familyId, [{ entity: 'care_tasks', record: { ...task, title: 'Đổi tên' } }])).body.rejected[0].code, 'forbidden');
  assert.equal((await caregiver.push(familyId, [{ entity: 'care_tasks', record: { ...task, done_at: new Date().toISOString(), done_by: parent.userId } }])).body.rejected[0].code, 'forbidden');
  const done = await caregiver.push(familyId, [{ entity: 'care_tasks', record: { ...task, done_at: new Date().toISOString(), done_by: caregiver.userId, log_id: mine.id } }]);
  assert.deepEqual(done.body.applied, [task.id]);

  // mẫu việc, tiêm chủng, thêm bé: chỉ Bố/Mẹ
  const tpl = { id: uuid(), family_id: familyId, child_id: childId, type: 'bath', title: 'Tắm', time_of_day: '18:30', repeat: 'daily', start_date: localDate() };
  assert.equal((await caregiver.push(familyId, [{ entity: 'task_templates', record: tpl }])).body.rejected[0].code, 'forbidden');
  const vac = { id: uuid(), child_id: childId, name: 'Lao (BCG)', status: 'done', given_at: '2026-10-02' };
  assert.equal((await caregiver.push(familyId, [{ entity: 'child_vaccinations', record: vac }])).body.rejected[0].code, 'forbidden');
  assert.deepEqual((await parent.push(familyId, [{ entity: 'child_vaccinations', record: vac }])).body.applied, [vac.id]);
  const kid = { id: uuid(), family_id: familyId, name: 'Na', birth_date: '2026-12-01' };
  assert.equal((await caregiver.push(familyId, [{ entity: 'children', record: kid }])).body.rejected[0].code, 'forbidden');
});

test('giao việc cho người ngoài gia đình → bị từ chối', async () => {
  const { parent, familyId, childId } = await family(app);
  const outsider = await register(app);
  const r = await parent.push(familyId, [{ entity: 'care_tasks', record: { id: uuid(), family_id: familyId, child_id: childId, date: '2026-12-16', time: '07:00', shift: 'morning', type: 'bottle', title: 'Bú', assignee_id: outsider.userId } }]);
  assert.equal(r.body.rejected[0].code, 'invalid');
});

test('mẫu việc hằng ngày → sinh đúng 7 việc, gọi lại không tăng; sửa mẫu cập nhật việc chưa làm; tắt mẫu xoá việc tương lai', async () => {
  const { parent, caregiver, familyId, childId } = await family(app, true);
  const today = localDate();
  const tpl = { id: uuid(), family_id: familyId, child_id: childId, type: 'bottle', title: 'Bú bình', time_of_day: '07:00', assignee_id: caregiver.userId, repeat: 'daily', active: true, start_date: today };
  await parent.push(familyId, [{ entity: 'task_templates', record: tpl }]);
  await parent.get(`/api/sync/pull?familyId=${familyId}`);
  const count = async () => (await pool.query('SELECT count(*)::int n FROM care_tasks WHERE template_id=$1 AND deleted_at IS NULL', [tpl.id])).rows[0].n;
  assert.equal(await count(), 7);
  await parent.get(`/api/sync/pull?familyId=${familyId}`);
  assert.equal(await count(), 7);
  // shift do server tính, không tin client
  const t0 = (await pool.query('SELECT * FROM care_tasks WHERE template_id=$1 AND date=$2', [tpl.id, today])).rows[0];
  assert.equal(t0.shift, 'morning');
  // đánh dấu việc hôm nay đã làm, rồi đổi giờ mẫu: việc đã làm giữ nguyên, việc khác đổi
  await caregiver.push(familyId, [{ entity: 'care_tasks', record: { ...t0, done_at: new Date().toISOString(), done_by: caregiver.userId } }]);
  await parent.push(familyId, [{ entity: 'task_templates', record: { ...tpl, time_of_day: '19:30', title: 'Bú bình tối' } }]);
  const rows = (await pool.query('SELECT date, time, shift, title FROM care_tasks WHERE template_id=$1 ORDER BY date', [tpl.id])).rows;
  assert.equal(rows[0].time, '07:00');
  assert.ok(rows.slice(1).every((r) => r.time === '19:30' && r.shift === 'evening' && r.title === 'Bú bình tối'));
  await parent.push(familyId, [{ entity: 'task_templates', record: { ...tpl, active: false } }]);
  assert.equal(await count(), 1);
});

test('sổ tiêm: hai mũi cùng tên (ví dụ Cúm mỗi năm) đều ghi được; thiếu tên bị từ chối', async () => {
  const { parent, familyId, childId } = await family(app);
  const a = { id: uuid(), child_id: childId, name: 'Cúm', status: 'done', given_at: '2026-10-02' };
  const b = { id: uuid(), child_id: childId, name: 'Cúm', status: 'planned', due_date: '2027-10-02' };
  assert.deepEqual((await parent.push(familyId, [{ entity: 'child_vaccinations', record: a }, { entity: 'child_vaccinations', record: b }])).body.applied, [a.id, b.id]);
  const r = await parent.push(familyId, [{ entity: 'child_vaccinations', record: { id: uuid(), child_id: childId, status: 'done', given_at: '2026-10-03' } }]);
  assert.equal(r.body.rejected[0].code, 'invalid');
  assert.match(r.body.rejected[0].message_vi, /Nhập tên mũi tiêm/);
});

test('hồ sơ bé: lưu nhóm máu, chiều dài lúc sinh, dị ứng; nhóm máu lạ bị từ chối', async () => {
  const { parent, familyId, childId } = await family(app);
  const base = { id: childId, family_id: familyId, name: 'Bin', birth_date: '2026-10-01', sex: 'male' };
  const ok = await parent.push(familyId, [{ entity: 'children', record: { ...base, blood_type: 'O+', birth_length_mm: 495, allergies: ' Đạm sữa bò ' } }]);
  assert.deepEqual(ok.body.applied, [childId]);
  const child = (await parent.get(`/api/sync/pull?familyId=${familyId}`)).body.children[0];
  assert.equal(child.blood_type, 'O+');
  assert.equal(child.birth_length_mm, 495);
  assert.equal(child.allergies, 'Đạm sữa bò');
  const bad = await parent.push(familyId, [{ entity: 'children', record: { ...base, blood_type: 'C+' } }]);
  assert.equal(bad.body.rejected[0].code, 'invalid');
});
