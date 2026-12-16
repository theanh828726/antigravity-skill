import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import { Client, pool, setup } from './helpers';

let app: FastifyInstance;
before(async () => (app = await setup()));
after(async () => {
  await app.close();
  await pool.end();
});

test('đăng ký → có phiên → /api/me đúng người dùng', async () => {
  const c = new Client(app);
  const r = await c.post('/api/auth/register', { email: 'Me@Mam.Test ', name: 'Mẹ', password: 'matkhau123' });
  assert.equal(r.status, 200);
  assert.match(c.cookie, /^mam_sid=/);
  const me = await c.get('/api/me');
  assert.equal(me.body.user.email, 'me@mam.test');
  assert.deepEqual(me.body.families, []);
});

test('email trùng (không phân biệt hoa thường) → 409', async () => {
  const r = await new Client(app).post('/api/auth/register', { email: 'ME@mam.test', name: 'X', password: 'matkhau123' });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, 'email_taken');
  assert.match(r.body.message_vi, /đã có tài khoản/);
});

test('mật khẩu ngắn → 400 kèm thông báo tiếng Việt', async () => {
  const r = await new Client(app).post('/api/auth/register', { email: 'x@mam.test', name: 'X', password: '123' });
  assert.equal(r.status, 400);
  assert.equal(r.body.message_vi, 'Mật khẩu cần ít nhất 8 ký tự');
});

test('sai mật khẩu → 401; sai 10 lần → 429', async () => {
  const c = new Client(app);
  const r = await c.post('/api/auth/login', { email: 'me@mam.test', password: 'saimatkhau' });
  assert.equal(r.status, 401);
  for (let i = 0; i < 9; i++) await c.post('/api/auth/login', { email: 'me@mam.test', password: 'saimatkhau' });
  const blocked = await c.post('/api/auth/login', { email: 'me@mam.test', password: 'matkhau123' });
  assert.equal(blocked.status, 429);
});

test('đăng nhập đúng → đăng xuất → /api/me 401', async () => {
  const c = new Client(app);
  assert.equal((await c.post('/api/auth/login', { email: 'other@mam.test', password: 'x' })).status, 401);
  await new Client(app).post('/api/auth/register', { email: 'bo@mam.test', name: 'Bố', password: 'matkhau123' });
  assert.equal((await c.post('/api/auth/login', { email: 'bo@mam.test', password: 'matkhau123' })).status, 200);
  assert.equal((await c.get('/api/me')).status, 200);
  await c.post('/api/auth/logout');
  assert.equal(c.cookie, '');
  assert.equal((await c.get('/api/me')).status, 401);
});

test('chưa đăng nhập → 401 có mã lỗi', async () => {
  const r = await new Client(app).get('/api/me');
  assert.equal(r.status, 401);
  assert.equal(r.body.code, 'unauthorized');
});
