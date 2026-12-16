// Ghi khi mất mạng → hàng đợi → có mạng thì tự đồng bộ
const { BASE, expect, newUser, setupParent, uniq, step } = require('./lib.cjs');

module.exports = async function offline(browser) {
  const A = await newUser(browser, { offlineOk: true });
  await step('Chuẩn bị gia đình', async () => {
    await setupParent(A.page, { email: uniq('off') });
  });

  await step('Mất mạng: vẫn ghi được, hiện "Chưa đồng bộ"', async () => {
    await A.ctx.setOffline(true);
    await A.page.getByRole('button', { name: 'Thay tã' }).first().click();
    await A.page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await A.page.getByText(/Offline · Chưa đồng bộ \(1\)/).waitFor({ timeout: 10000 });
    await A.page.getByText('Ướt').first().waitFor();
  });

  await step('Có mạng lại: tự gửi lên server', async () => {
    await A.ctx.setOffline(false);
    await A.page.getByText(/Chưa đồng bộ/).waitFor({ state: 'detached', timeout: 20000 });
    const familyId = await A.page.evaluate(() => localStorage.getItem('mam:family'));
    const res = await A.page.request.get(`${BASE}/api/sync/pull?familyId=${familyId}`);
    const data = await res.json();
    expect(data.care_logs.some((l) => l.type === 'diaper'), 'server đã có bản ghi thay tã');
  });

  expect(A.errors.length === 0, `console sạch: ${A.errors.join(' | ')}`);
  await A.ctx.close();
};
