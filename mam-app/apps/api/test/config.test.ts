import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productionConfigProblems } from '../src/config';

const safe = { databaseUrl: 'postgres://mam:x@db/mam', webUrl: 'https://mam.example.vn', vapidPublic: 'p', vapidPrivate: 'k', localPreview: false };

test('cấu hình production đầy đủ → không có lỗi', () => {
  assert.deepEqual(productionConfigProblems(safe), []);
});

test('production thật vẫn bắt buộc HTTPS và khoá VAPID', () => {
  const p = productionConfigProblems({ ...safe, webUrl: 'http://localhost:8080', vapidPublic: '', vapidPrivate: '' });
  assert.equal(p.length, 2);
});

test('LOCAL_PREVIEW: cho phép http://localhost và không có VAPID', () => {
  assert.deepEqual(productionConfigProblems({ ...safe, webUrl: 'http://localhost:8080', vapidPublic: '', vapidPrivate: '', localPreview: true }), []);
  assert.deepEqual(productionConfigProblems({ ...safe, webUrl: 'http://127.0.0.1:8080', vapidPublic: '', vapidPrivate: '', localPreview: true }), []);
});

test('LOCAL_PREVIEW không mở khoá cho tên miền thật', () => {
  const p = productionConfigProblems({ ...safe, webUrl: 'http://mam.example.vn', vapidPublic: '', vapidPrivate: '', localPreview: true });
  assert.ok(p.some((m) => /LOCAL_PREVIEW/.test(m)));
  assert.ok(p.some((m) => /https/.test(m)));
});

test('LOCAL_PREVIEW vẫn chặn mật khẩu mẫu mam_dev', () => {
  const p = productionConfigProblems({ ...safe, databaseUrl: 'postgres://mam:mam_dev@db/mam', webUrl: 'http://localhost:8080', localPreview: true });
  assert.ok(p.some((m) => /mam_dev/.test(m)));
});
