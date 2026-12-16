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

  await step('Nhập vài dòng sổ tiêm', async () => {
    await page.goto(`${BASE}/tiem-chung`);
    await page.getByRole('button', { name: 'Nhập từ sổ tiêm' }).first().click();
    const dlg = page.getByRole('dialog');
    for (const [name, date] of [['Viêm gan B sơ sinh', '2026-10-12'], ['Lao (BCG)', '2026-10-20']]) {
      await dlg.getByLabel('Tên mũi tiêm').fill(name);
      await dlg.getByLabel('Ngày tiêm').fill(date);
      await dlg.getByLabel('Nơi tiêm').fill('Trạm y tế phường');
      await page.getByRole('button', { name: 'Lưu & nhập tiếp' }).click();
      await page.getByText(`Đã lưu ${name}`).waitFor();
    }
    await dlg.getByLabel('Tên mũi tiêm').fill('5 trong 1 — mũi 1');
    await dlg.getByLabel('Ngày tiêm').fill('2026-12-12');
    await dlg.getByLabel('Sổ có hẹn mũi tiếp theo').check();
    await dlg.getByLabel('Mũi hẹn').fill('5 trong 1 — mũi 2');
    await dlg.getByLabel('Ngày hẹn').fill(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
    await page.getByText('Đã lưu Lao (BCG)').waitFor({ state: 'hidden', timeout: 10000 });
    // Cuộn khung cuộn của sheet tới cuối để chụp phần "Sổ có hẹn mũi tiếp theo"
    const top = await dlg.getByLabel('Mũi hẹn').evaluate((el) => {
      const box = el.closest('.overflow-y-auto');
      box.scrollTop = box.scrollHeight;
      return box.scrollTop;
    });
    expect(top > 0, `sheet cuộn được (scrollTop=${top})`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, 'nhap-so-tiem-light.png') });
    await page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await page.getByText('Đã tiêm 3 mũi').waitFor();
  });

  await step('Mở form Sửa thông tin bé', async () => {
    await page.goto(`${BASE}/gia-dinh`);
    await page.getByRole('button', { name: /Bin.*sinh/ }).click();
    const dlg = page.getByRole('dialog', { name: /Sửa thông tin Bin/ });
    await dlg.waitFor();
    expect(await dlg.getByLabel('Ngày sinh').inputValue() !== '', 'ngày sinh đã điền sẵn');
    await dlg.getByLabel('Cân nặng lúc sinh (kg)').fill('3,2');
    await dlg.getByLabel('Chiều dài lúc sinh (cm)').fill('49,5');
    await dlg.getByLabel('Nhóm máu').selectOption('O+');
    await dlg.getByLabel('Dị ứng').fill('Đạm sữa bò');
    await dlg.getByLabel('Nhóm máu').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, 'sua-thong-tin-be-light.png') });
    await dlg.getByRole('button', { name: 'Lưu', exact: true }).click();
    await dlg.waitFor({ state: 'hidden' });
    await page.getByText('Dị ứng: Đạm sữa bò').waitFor();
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
