// Chụp màn hình các trang chính ở chế độ sáng và đêm (iPhone 14) vào mam-app/screenshots/
const path = require('node:path');
const fs = require('node:fs');
const { BASE, expect, newUser, setupParent, uniq, step } = require('./lib.cjs');

const OUT = path.resolve(__dirname, '../../screenshots');
const PAGES = [
  ['hom-nay', '/'],
  ['cung-cham', '/cung-cham'],
  ['tiem-chung', '/tiem-chung'],
  ['thong-ke', '/thong-ke'],
  ['lich-su', '/lich-su'],
  ['gia-dinh', '/gia-dinh'],
];

module.exports = async function screens(browser) {
  fs.mkdirSync(OUT, { recursive: true });
  const A = await newUser(browser);
  const { page } = A;
  await step('Tạo dữ liệu mẫu qua giao diện', async () => {
    await setupParent(page, { email: uniq('shot') });
    for (const [type, pick] of [['Bú bình', '150 ml'], ['Bú bình', '120 ml']]) {
      await page.getByRole('button', { name: type }).first().click();
      await page.getByRole('button', { name: pick }).click();
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    }
    await page.getByRole('button', { name: 'Thay tã' }).first().click();
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.getByRole('button', { name: 'Giấc ngủ' }).first().click();
    await page.getByRole('radio', { name: 'Nhập tay' }).click();
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.goto(`${BASE}/cung-cham`);
    for (const [kind, time] of [['Tắm', '18:00'], ['Bú bình', '21:00'], ['Uống thuốc', '08:00']]) {
      await page.getByRole('button', { name: 'Thêm việc' }).first().click();
      await page.getByRole('dialog').getByRole('radio', { name: kind }).click();
      await page.getByLabel('Giờ').fill(time);
      await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    }
  });

  for (const mode of ['light', 'night']) {
    await step(`Chụp ${PAGES.length} màn hình (${mode === 'light' ? 'sáng' : 'đêm'})`, async () => {
      await page.evaluate((m) => localStorage.setItem('mam:theme', m), mode);
      for (const [name, url] of PAGES) {
        await page.goto(`${BASE}${url}`);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(400);
        const theme = await page.evaluate(() => document.documentElement.dataset.theme);
        expect(theme === mode, `chế độ ${mode} được áp dụng (${theme})`);
        await page.screenshot({ path: path.join(OUT, `${name}-${mode}.png`) });
      }
    });
  }
  expect(A.errors.length === 0, `console sạch: ${A.errors.join(' | ')}`);
  await A.ctx.close();
};
