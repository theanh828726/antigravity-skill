// Luồng chính: hai người dùng (Bố/Mẹ + Người chăm) cùng một gia đình
const { BASE, expect, newUser, register, setupParent, uniq, step } = require('./lib.cjs');

module.exports = async function flows(browser) {
  const A = await newUser(browser);
  const B = await newUser(browser);
  let invite;

  await step('Bố/Mẹ đăng ký, tạo gia đình, thêm bé, tạo lời mời', async () => {
    invite = await setupParent(A.page, { email: uniq('me') });
    expect(invite.includes('/moi/'), 'có liên kết mời');
  });

  await step('Người chăm mở lời mời, tạo tài khoản và tham gia', async () => {
    const path = new URL(invite).pathname;
    await B.page.goto(`${BASE}${path}`);
    await B.page.getByText('Người chăm — ghi nhật ký').waitFor();
    await B.page.getByRole('link', { name: 'Tạo tài khoản để tham gia' }).click();
    await register(B.page, 'Bà nội', uniq('ba'), path);
    await B.page.getByRole('button', { name: 'Tham gia gia đình' }).click();
    await B.page.getByText('Nhịp hôm nay').waitFor();
  });

  await step('Bố/Mẹ ghi bú bình 120 ml → Người chăm thấy ngay (đồng bộ)', async () => {
    await A.page.getByRole('button', { name: 'Bú bình' }).first().click();
    await A.page.getByRole('button', { name: '120 ml' }).click();
    await A.page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await B.page.getByText('120 ml sữa công thức').waitFor({ timeout: 15000 });
  });

  await step('Người chăm không sửa được bản ghi của người khác', async () => {
    const editBtn = B.page.getByRole('button', { name: /^Sửa Bú bình/ });
    expect((await editBtn.count()) === 0, 'không có nút sửa bản ghi của Bố/Mẹ');
  });

  await step('Bố/Mẹ tạo việc Thay tã giao cho Bà nội', async () => {
    await A.page.goto(`${BASE}/cung-cham`);
    await A.page.getByRole('button', { name: 'Thêm việc' }).first().click();
    await A.page.getByRole('dialog').getByRole('radio', { name: 'Thay tã' }).click();
    await A.page.getByLabel('Giờ').fill('23:30');
    await A.page.getByLabel('Giao cho').selectOption({ label: 'Bà nội' });
    await A.page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await A.page.getByText('Bà nội', { exact: false }).first().waitFor();
  });

  await step('Người chăm thấy việc, không có nút Thêm việc, bấm Đã làm', async () => {
    await B.page.goto(`${BASE}/cung-cham`);
    await B.page.getByRole('button', { name: /Đã làm: Thay tã/ }).waitFor({ timeout: 15000 });
    expect((await B.page.getByRole('button', { name: 'Thêm việc' }).count()) === 0, 'Người chăm không thấy nút Thêm việc');
    await B.page.getByRole('button', { name: /Đã làm: Thay tã/ }).click();
    await B.page.getByRole('dialog', { name: 'Ghi thay tã' }).waitFor();
    await B.page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await B.page.getByText('1/1 việc đã xong').waitFor();
  });

  await step('Bố/Mẹ thấy việc đã được Bà nội làm', async () => {
    await A.page.getByText('1/1 việc đã xong').waitFor({ timeout: 15000 });
  });

  await step('Bố/Mẹ nhập 2 dòng từ sổ tiêm (Lưu & nhập tiếp) kèm lịch hẹn', async () => {
    await A.page.goto(`${BASE}/tiem-chung`);
    await A.page.getByText('Sổ tiêm của Bin đang trống').waitFor();
    await A.page.getByRole('button', { name: 'Nhập từ sổ tiêm' }).first().click();
    const dlg = A.page.getByRole('dialog');
    await dlg.getByLabel('Tên mũi tiêm').fill('Viêm gan B sơ sinh');
    await dlg.getByLabel('Ngày tiêm').fill('2026-10-12');
    await dlg.getByLabel('Nơi tiêm').fill('Bệnh viện Từ Dũ');
    await A.page.getByRole('button', { name: 'Lưu & nhập tiếp' }).click();
    await A.page.getByText('Đã lưu Viêm gan B sơ sinh').waitFor();
    expect((await dlg.getByLabel('Tên mũi tiêm').inputValue()) === '', 'form trống để nhập dòng tiếp');
    await dlg.getByLabel('Tên mũi tiêm').fill('Lao (BCG)');
    await dlg.getByLabel('Ngày tiêm').fill('2026-10-20');
    await dlg.getByLabel('Sổ có hẹn mũi tiếp theo').check();
    await dlg.getByLabel('Mũi hẹn').fill('5 trong 1 — mũi 1');
    const d = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    await dlg.getByLabel('Ngày hẹn').fill(d);
    await A.page.getByRole('button', { name: 'Lưu', exact: true }).click();
    await A.page.getByText('Đã tiêm 2 mũi').waitFor();
    await A.page.getByText(/Hẹn tiếp theo: 5 trong 1 — mũi 1/).waitFor();
  });

  await step('Trang Hôm nay báo lịch tiêm sắp đến hẹn', async () => {
    await A.page.goto(`${BASE}/`);
    await A.page.getByText('1 lịch tiêm sắp đến hẹn').waitFor();
  });

  await step('Người chăm xem sổ tiêm nhưng không sửa được', async () => {
    await B.page.goto(`${BASE}/tiem-chung`);
    await B.page.getByText('Đã tiêm 2 mũi').waitFor({ timeout: 15000 });
    expect((await B.page.getByRole('button', { name: 'Nhập từ sổ tiêm' }).count()) === 0, 'không có nút nhập sổ');
    await B.page.getByRole('button', { name: /Viêm gan B sơ sinh/ }).click();
    const sheet = B.page.getByRole('dialog', { name: 'Viêm gan B sơ sinh' });
    await sheet.getByText('Chỉ Bố/Mẹ được ghi hoặc sửa sổ tiêm.').waitFor();
    await sheet.getByText('Bệnh viện Từ Dũ').waitFor();
    expect((await sheet.getByRole('button', { name: 'Lưu', exact: true }).count()) === 0, 'không có nút Lưu');
    await B.page.keyboard.press('Escape');
  });

  await step('Bố/Mẹ ghi nhóm máu, chiều dài lúc sinh, dị ứng → Người chăm thấy cảnh báo dị ứng', async () => {
    await A.page.goto(`${BASE}/gia-dinh`);
    await A.page.getByRole('button', { name: /Bin.*sinh/ }).click();
    const dlg = A.page.getByRole('dialog', { name: /Sửa thông tin Bin/ });
    await dlg.getByLabel('Chiều dài lúc sinh (cm)').fill('49,5');
    await dlg.getByLabel('Nhóm máu').selectOption({ label: 'O Rh+' });
    await dlg.getByLabel('Dị ứng').fill('Đạm sữa bò');
    await dlg.getByRole('button', { name: 'Lưu', exact: true }).click();
    await dlg.waitFor({ state: 'hidden' });
    await A.page.getByText(/nhóm\smáu\sO\sRh\+/).waitFor();
    await A.page.getByText('Dị ứng: Đạm sữa bò').waitFor();
    // mở lại: giá trị được giữ đúng
    await A.page.getByRole('button', { name: /Bin.*sinh/ }).click();
    expect((await dlg.getByLabel('Chiều dài lúc sinh (cm)').inputValue()) === '49,5', 'chiều dài giữ 49,5');
    expect((await dlg.getByLabel('Nhóm máu').inputValue()) === 'O+', 'nhóm máu giữ O+');
    await dlg.getByLabel('Chiều dài lúc sinh (cm)').fill('80');
    await dlg.getByRole('button', { name: 'Lưu', exact: true }).click();
    await dlg.getByText('Chiều dài lúc sinh nên trong khoảng 20–65 cm').waitFor();
    await A.page.keyboard.press('Escape');
    await B.page.goto(`${BASE}/`);
    await B.page.getByRole('note').getByText('Đạm sữa bò').waitFor({ timeout: 15000 });
  });

  await step('Xoá bản ghi rồi Hoàn tác', async () => {
    await A.page.goto(`${BASE}/lich-su`);
    await A.page.getByRole('button', { name: /^Sửa Bú bình/ }).click();
    await A.page.getByRole('button', { name: 'Xoá bản ghi này' }).click();
    await A.page.getByRole('button', { name: 'Hoàn tác' }).click();
    await A.page.getByText('120 ml sữa công thức').waitFor();
  });

  await step('Bấm giờ giấc ngủ → Bé dậy lưu giấc ngủ', async () => {
    await A.page.goto(`${BASE}/`);
    await A.page.getByRole('button', { name: 'Giấc ngủ' }).first().click();
    await A.page.getByRole('button', { name: 'Bắt đầu ngủ' }).click();
    await A.page.getByText('Bin đang ngủ').waitFor();
    await A.page.getByRole('button', { name: 'Bé dậy' }).click();
    await A.page.getByText('Đã lưu giấc ngủ').waitFor();
  });

  await step('Đường dẫn lạ hiện trang 404 tiếng Việt', async () => {
    await A.page.goto(`${BASE}/khong-ton-tai`);
    await A.page.getByText('Không tìm thấy trang').waitFor();
  });

  expect(A.errors.length === 0, `console Bố/Mẹ sạch: ${A.errors.join(' | ')}`);
  expect(B.errors.length === 0, `console Người chăm sạch: ${B.errors.join(' | ')}`);
  await A.ctx.close();
  await B.ctx.close();
};
