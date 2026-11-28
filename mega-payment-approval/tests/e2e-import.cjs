/** UI test: Admin -> Users -> Import CSV (preview with errors -> import valid rows -> credentials download). Needs API + web dev server + demo seed + Playwright. */
const { chromium } = require('playwright');
const fs = require('fs'); const os = require('os'); const path = require('path');
const BASE = process.env.WEB_URL ?? 'http://localhost:5173';
(async () => {
  const stamp = Date.now();
  const csv = [
    'email;full_name;position;company;department;roles;lang;password',
    `import.a.${stamp}@mega.vn;Nguyễn Import A;NV;MEGA;KD;requester;vi;`,
    `import.b.${stamp}@mega.vn;Trần Import B;TP;MEGA;KD;approver;en;`,
    'not-an-email;Lỗi Một;NV;MEGA;KD;requester;en;',
    `import.c.${stamp}@mega.vn;Lỗi Hai;ZZZ;MEGA;KD;requester;en;`,
    `import.d.${stamp}@mega.vn;Lỗi Ba;NV;MEGA;KD;boss;en;`,
  ].join('\n');
  const file = path.join(os.tmpdir(), `users-${stamp}.csv`); fs.writeFileSync(file, '﻿' + csv);
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.text().includes('[i18n-missing]')) errors.push(m.text()); });
  await page.goto(BASE);
  await page.fill('input[type=email]', 'admin@mega.vn'); await page.fill('input[autocomplete=current-password]', 'Mega@2026'); await page.click('button[type=submit]');
  await page.waitForSelector('header');
  await page.click('header button[aria-pressed]:has-text("en")');
  await page.goto(BASE + '/admin'); await page.waitForSelector('table');
  await page.click('button:has-text("Import CSV")');
  await page.setInputFiles('[role=dialog] input[type=file]', file);
  await page.waitForSelector('text=2 valid');
  const text = await page.locator('[role=dialog]').innerText();
  const ok = /2 valid/.test(text) && /3 with errors/.test(text) && /Invalid email/.test(text) && /Unknown job title code: ZZZ/.test(text) && /Unknown role: boss/.test(text);
  console.log('preview shows 2 valid / 3 with errors, with readable reasons:', ok ? '✓' : '✗ FAIL');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(os.tmpdir(), 'import-preview.png') });
  await page.click('[role=dialog] button:has-text("Import 2 valid users")');
  await page.waitForSelector('text=2 users created');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[role=dialog] button:has-text("Download credentials")')]);
  const p = path.join(os.tmpdir(), dl.suggestedFilename()); await dl.saveAs(p);
  const out = fs.readFileSync(p, 'utf8');
  const creds = /temporary_password/.test(out) && out.split(/\r?\n/).filter(Boolean).length === 3;
  console.log('credentials CSV downloaded with 2 users + temporary passwords:', creds ? '✓' : '✗ FAIL');
  await page.click('[role=dialog] button:has-text("Done")');
  await page.fill('input[aria-label="Search users"]', `import.a.${stamp}`);
  await page.waitForSelector(`text=import.a.${stamp}@mega.vn`);
  console.log('new user appears in the Users table ✓');
  // the new user must change the temporary password
  const ctx2 = await browser.newContext(); const p2 = await ctx2.newPage();
  const pw = out.split(/\r?\n/)[1].split(',')[2];
  await p2.goto(BASE); await p2.fill('input[type=email]', `import.a.${stamp}@mega.vn`); await p2.fill('input[autocomplete=current-password]', pw); await p2.click('button[type=submit]');
  await p2.waitForSelector('text=/change your temporary password|đổi mật khẩu tạm thời/i');
  console.log('first login shows the "change your temporary password" banner ✓');
  await browser.close();
  if (!ok || !creds || errors.length) { console.log('FAILED', errors); process.exit(1); }
  console.log('Import UI test passed');
})().catch((e) => { console.error('E2E FAIL:', e.message.split('\n')[0]); process.exit(1); });
