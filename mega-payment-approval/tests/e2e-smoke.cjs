/**
 * UI smoke test: every role opens every page it should see, in English and Vietnamese.
 * Fails on: JavaScript errors, missing Vietnamese translations ("[i18n-missing]" in the dev build),
 * "System error" banners, or pages that never render.
 *
 * Needs: API (4000) + web dev server (5173) running, fresh demo seed, and Playwright:  npm i -D playwright
 *   node tests/e2e-smoke.cjs
 */
const { chromium } = require('playwright');
const BASE = process.env.WEB_URL ?? 'http://localhost:5173';

const ROLES = [
  ['admin@mega.vn', ['/', '/approvals', '/requests', '/requests/new', '/accounting', '/dashboard', '/budgets', '/reports', '/admin', '/profile']],
  ['ceo@mega.vn', ['/', '/dashboard', '/budgets', '/reports', '/approvals', '/requests', '/profile']],
  ['fd@mega.vn', ['/', '/dashboard', '/budgets', '/reports', '/approvals']],
  ['gd.mega@mega.vn', ['/', '/approvals', '/dashboard', '/budgets', '/reports']],
  ['tp.kd.mega@mega.vn', ['/', '/approvals', '/requests', '/requests/new']],
  ['kt1.mega@mega.vn', ['/', '/accounting', '/budgets', '/requests']],
  ['ktt.mega@mega.vn', ['/', '/accounting', '/approvals', '/budgets']],
  ['nv.kd1.mega@mega.vn', ['/', '/requests', '/requests/new', '/profile']],
];
const ADMIN_TABS = ['Users', 'Companies / Branches', 'Departments', 'Job titles', 'Approval chains', 'Expense categories', 'Forms', 'Email templates', 'Email log', 'Reminders & quick approve'];

(async () => {
  const browser = await chromium.launch();
  let checks = 0; const problems = [];
  for (const lang of ['en', 'vi']) {
    for (const [email, routes] of ROLES) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'en-GB' });
      const page = await ctx.newPage();
      const where = () => `[${lang}] ${email} ${page.url().replace(BASE, '')}`;
      page.on('pageerror', (e) => problems.push(`${where()} JS error: ${e.message}`));
      page.on('console', (m) => { const t = m.text(); if (t.includes('[i18n-missing]')) problems.push(`${where()} missing translation: ${t.replace('[i18n-missing]', '').trim()}`); });
      await page.goto(BASE);
      await page.fill('input[type=email]', email);
      await page.fill('input[autocomplete=current-password]', 'Mega@2026');
      await page.click('button[type=submit]');
      await page.waitForSelector('header');
      await page.click(`header button[aria-pressed]:has-text("${lang}")`, { timeout: 8000 }).catch((e) => problems.push(`[${lang}] ${email} language toggle: ${e.message.split('\n')[0]}`));
      const safe = async (label, fn) => { try { await fn(); } catch (e) { problems.push(`${where()} ${label}: ${e.message.split('\n')[0]}`); } };
      for (const route of routes) {
        await safe('open ' + route, async () => {
        await page.goto(BASE + route);
        await page.waitForSelector('main h1', { timeout: 15000 }).catch(() => problems.push(`${where()} page did not render a heading`));
        await page.waitForTimeout(500);
        if (await page.locator('text=System error').count()) problems.push(`${where()} shows "System error"`);
        if (await page.locator('[role=alert]').count()) problems.push(`${where()} shows an error banner: ${(await page.locator('[role=alert]').first().innerText()).slice(0, 80)}`);
        checks++;
        });
      }
      if (email === 'admin@mega.vn') {
        await page.goto(BASE + '/admin');
        for (const tab of lang === 'en' ? ADMIN_TABS : []) {
          await safe('admin tab ' + tab, async () => {
          await page.click(`button[role=tab]:has-text("${tab}")`, { timeout: 8000 });
          await page.waitForTimeout(400);
          if (await page.locator('text=System error').count()) problems.push(`${where()} admin tab "${tab}" shows "System error"`);
          checks++;
          });
        }
        if (lang === 'vi') for (const tab of await page.locator('button[role=tab]').all()) { await tab.click(); await page.waitForTimeout(300); checks++; }
      }
      // open a request detail
      if (email === 'nv.kd1.mega@mega.vn') {
        await page.goto(BASE + '/requests');
        await page.waitForSelector('table');
        await page.locator('tbody tr a').first().click();
        await page.waitForSelector('text=/Processing history|Lịch sử xử lý/');
        checks++;
      }
      await ctx.close();
    }
  }
  await browser.close();
  console.log(`${checks} page checks across ${ROLES.length} roles × 2 languages`);
  if (problems.length) { console.log('\nPROBLEMS:\n - ' + [...new Set(problems)].join('\n - ')); process.exit(1); }
  console.log('No JavaScript errors, no missing translations, no error banners.');
})().catch((e) => { console.error('E2E FAIL:', e.message.split('\n')[0]); process.exit(1); });
