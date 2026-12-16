// Chạy E2E: dùng API (4100) + web (5174) đang chạy, hoặc tự khởi động nếu chưa có
const { execSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const procs = [];

async function up(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}
async function ensure(name, url, args) {
  if (await up(url)) return;
  console.log(`Khởi động ${name}…`);
  const p = spawn('npm', args, { cwd: ROOT, stdio: 'ignore', detached: true });
  procs.push(p);
  for (let i = 0; i < 60; i++) {
    if (await up(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${name} không khởi động được (${url})`);
}

(async () => {
  await ensure('API', 'http://localhost:4100/api/health', ['run', 'dev:api']);
  await ensure('web', 'http://localhost:5174/', ['run', 'dev:web']);
  const only = process.argv.slice(2);
  const suites = ['flows', 'offline', 'pwa', 'screens'].filter((s) => !only.length || only.includes(s));
  if (suites.includes('pwa')) {
    // PWA thật cần bản build (service worker chỉ precache khi build)
    if (!fs.existsSync(path.join(ROOT, 'apps/web/dist/sw.js'))) {
      console.log('Build web cho bài PWA…');
      execSync('npm run build', { cwd: ROOT, stdio: 'ignore' });
    }
    await ensure('web (bản build)', 'http://localhost:5180/', ['run', 'preview', '-w', 'apps/web', '--', '--port', '5180', '--strictPort']);
  }
  const browser = await chromium.launch();
  let failed = 0;
  for (const s of suites) {
    console.log(`\n▶ ${s}`);
    try {
      await require(`./${s}.cjs`)(browser);
    } catch (e) {
      failed++;
      console.error(`  ${e.message.split('\n')[0]}`);
    }
  }
  await browser.close();
  for (const p of procs) {
    try {
      process.kill(-p.pid);
    } catch {}
  }
  console.log(failed ? `\n${failed}/${suites.length} bộ E2E thất bại` : `\nTất cả ${suites.length} bộ E2E đạt`);
  process.exit(failed ? 1 : 0);
})();
