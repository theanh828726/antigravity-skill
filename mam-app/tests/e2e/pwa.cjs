// PWA trên bản build: service worker cache vỏ ứng dụng → tắt mạng, tải lại vẫn mở được
const { expect, newUser, setupParent, uniq, step } = require('./lib.cjs');

const BASE = process.env.E2E_PWA_BASE ?? 'http://localhost:5180';

module.exports = async function pwa(browser) {
  const A = await newUser(browser, { serviceWorkers: 'allow', offlineOk: true });
  const { page, ctx } = A;
  await step('Bản build có manifest và service worker', async () => {
    await page.goto(`${BASE}/dang-nhap`);
    const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
    expect(manifest.short_name === 'Mầm' && manifest.display === 'standalone', 'manifest hợp lệ');
    await page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.ready.then(() => true), null, { timeout: 15000 });
  });
  await step('Đăng ký và vào app trên bản build', async () => {
    await page.goto(`${BASE}/`);
    await setupParent(page, { email: uniq('pwa'), base: BASE });
    await page.evaluate(() => navigator.serviceWorker.ready);
  });
  await step('Tắt mạng, tải lại trang: app vẫn mở với dữ liệu đã lưu', async () => {
    await ctx.setOffline(true);
    await page.reload();
    await page.getByText('Nhịp hôm nay').waitFor({ timeout: 15000 });
    await page.getByText(/Offline/).waitFor({ timeout: 15000 });
    await ctx.setOffline(false);
  });
  expect(A.errors.length === 0, `console sạch: ${A.errors.join(' | ')}`);
  await ctx.close();
};
