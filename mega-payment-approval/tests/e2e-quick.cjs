/** UI test: open the quick-approve link from an email (no sign-in), decide with the PIN. Needs API + web dev server + demo seed + Playwright. */
const { chromium } = require('playwright');
const fs = require('fs'); const os = require('os'); const path = require('path');
const API = process.env.API_URL ?? 'http://localhost:4000';
const BASE = process.env.WEB_URL ?? 'http://localhost:5173';
const OUT = process.env.SHOTS ?? os.tmpdir();
const login = async (email) => { const r = await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Mega@2026' }) }); return r.headers.get('set-cookie').split(';')[0]; };
const call = async (cookie, method, url, body) => { const r = await fetch(API + url, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: body ? JSON.stringify(body) : undefined }); return r.json(); };

(async () => {
  const staff = await login('nv.kd1.mega@mega.vn'), admin = await login('admin@mega.vn');
  const me = await call(staff, 'GET', '/api/me');
  const make = async (title) => {
    const c = await call(staff, 'POST', '/api/requests', { companyId: 1, templateId: 1, departmentId: me.department.id, title, payeeName: 'Công ty TNHH Khách sạn Sài Gòn', formData: { reason: 'Tiếp khách', cost_code: 'CP-001', commitment: true }, lines: [{ categoryId: 10, description: 'Chi phí tiếp khách', amount: 2579400, vatRate: 0 }] });
    const sub = await call(staff, 'POST', `/api/requests/${c.id}/submit`, {});
    const logs = (await call(admin, 'GET', '/api/admin/email-logs?limit=100')).items;
    const mail = logs.find((m) => m.request_code === sub.code && m.template_code === 'approval_request' && /\/q\//.test(m.body) && /tp\.kd\.mega@mega\.vn/.test(m.subject + m.body));
    return { id: c.id, link: /http\S+\/q\/[A-Za-z0-9_-]+/.exec(mail.body)[0].replace(/^https?:\/\/[^/]+/, BASE) };
  };
  const browser = await chromium.launch();
  const problems = [];
  const open = async (lang, w = 1000) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1.5 });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push(e.message));
    p.on('console', (m) => { if (m.text().includes('[i18n-missing]')) problems.push(m.text()); });
    await p.addInitScript((l) => localStorage.setItem('mega.lang', l), lang);
    return p;
  };
  const pin = async (p, d) => { for (const [i, c] of [...d].entries()) await p.fill(`input[aria-label="PIN ${i + 1}"]`, c); };

  // 1) English: approve
  const a = await make('Tiếp khách – Khách sạn Sài Gòn');
  let p = await open('en');
  await p.goto(a.link); await p.waitForSelector('text=Quick approval'); await p.waitForSelector('text=Tiếp khách – Khách sạn Sài Gòn');
  console.log('page shows request, amount and words:', (await p.locator('body').innerText()).includes('Two million five hundred seventy-nine thousand four hundred dong') ? '✓' : '✗ FAIL');
  await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, 'quick-1-summary.png') });
  await p.click('button:has-text("Approve")'); await p.waitForSelector('input[aria-label="PIN 1"]');
  await pin(p, '000000'); await p.click('button:has-text("Approve") >> nth=-1'); await p.waitForSelector('[role=alert]');
  console.log('wrong PIN message:', (await p.locator('[role=alert]').innerText()).trim());
  await pin(p, '123456'); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, 'quick-2-pin.png') });
  await p.click('button:has-text("Approve") >> nth=-1'); await p.waitForSelector('text=You can close this page');
  await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, 'quick-3-done.png') });
  console.log('approved from the email link ✓');
  await p.reload(); await p.waitForSelector('text=This link cannot be used');
  console.log('reopening the link shows "cannot be used" ✓');
  await p.screenshot({ path: path.join(OUT, 'quick-4-used.png') });

  // 2) Vietnamese: reject with note on mobile
  const b = await make('Chi phí hội nghị khách hàng');
  p = await open('vi', 390);
  await p.goto(b.link); await p.waitForSelector('text=Duyệt nhanh');
  await p.click('button:has-text("Từ chối")'); await p.waitForSelector('textarea');
  await p.fill('textarea', 'Chưa có trong kế hoạch quý này'); await pin(p, '123456');
  await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, 'quick-5-mobile-vi.png') });
  await p.click('button:has-text("Từ chối") >> nth=-1'); await p.waitForSelector('text=Bạn có thể đóng trang này');
  const st = await call(staff, 'GET', `/api/requests/${b.id}`);
  console.log('Vietnamese reject on mobile → request status:', st.status, st.status === 'rejected' ? '✓' : '✗ FAIL');

  // 3) invalid link
  p = await open('en'); await p.goto(BASE + '/q/' + 'x'.repeat(43)); await p.waitForSelector('text=This link cannot be used');
  console.log('invalid link handled ✓');
  await browser.close();
  if (problems.length) { console.log('PROBLEMS', [...new Set(problems)]); process.exit(1); }
  console.log('Quick approve UI test passed');
})().catch((e) => { console.error('E2E FAIL:', e.message.split('\n')[0]); process.exit(1); });
