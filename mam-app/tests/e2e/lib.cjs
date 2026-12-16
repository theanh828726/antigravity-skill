// Tiện ích chung cho E2E Mầm (Playwright, không cần @playwright/test)
const { chromium, devices } = require('playwright');

const BASE = process.env.E2E_BASE ?? 'http://localhost:5174';
const PHONE = devices['iPhone 14'];

function expect(cond, msg) {
  if (!cond) throw new Error(`Kiểm tra thất bại: ${msg}`);
}

async function newUser(browser, opts = {}) {
  const ctx = await browser.newContext({ ...PHONE, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', serviceWorkers: 'block', ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    // 401 của /api/me trước khi đăng nhập là bình thường
    if (/status of 401/.test(t)) return;
    // lỗi mạng khi cố ý tắt mạng trong bài offline
    if (opts.offlineOk && /ERR_INTERNET_DISCONNECTED|Failed to fetch|net::/.test(t)) return;
    errors.push(t);
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return { ctx, page, errors };
}

async function register(page, name, email, next = '', base = BASE) {
  await page.goto(`${base}/dang-ky${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  await page.getByLabel('Tên của bạn').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill('matkhau-an-toan-1');
  await page.getByRole('button', { name: 'Tạo tài khoản' }).click();
}

/** Đăng ký Bố/Mẹ, tạo gia đình + bé; trả về liên kết mời Người chăm */
async function setupParent(page, { email, childName = 'Bin', birth = '2026-10-12', base = BASE }) {
  await register(page, 'Mẹ Lan', email, '', base);
  await page.waitForURL(/\/bat-dau/);
  await page.getByLabel('Tên gia đình').fill('Nhà Lan');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await page.getByLabel('Tên hoặc tên ở nhà của bé').fill(childName);
  await page.getByLabel('Ngày sinh').fill(birth);
  await page.getByRole('button', { name: 'Lưu và tiếp tục' }).click();
  await page.getByRole('button', { name: 'Tạo liên kết mời' }).click();
  const link = (await page.getByLabel('Liên kết mời').textContent()).trim();
  await page.getByRole('button', { name: 'Vào Mầm' }).click();
  await page.getByText('Nhịp hôm nay').waitFor();
  return link;
}

const uniq = (p) => `${p}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    console.log(`  ✓ ${name} (${Date.now() - t} ms)`);
  } catch (e) {
    console.log(`  ✗ ${name}`);
    throw e;
  }
}

module.exports = { chromium, BASE, expect, newUser, register, setupParent, uniq, step };
