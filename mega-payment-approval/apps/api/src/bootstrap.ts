/**
 * Khởi tạo hệ thống THẬT (không có dữ liệu demo). Chạy một lần sau `migrate`:
 *
 *   ADMIN_EMAIL=it@your-company.vn ADMIN_NAME="IT Admin" [ADMIN_PASSWORD=...] \
 *   [COMPANY_CODE=HCM COMPANY_NAME="MEGA We Care - Ho Chi Minh" COMPANY_NAME_VI="MEGA We Care - TP. Hồ Chí Minh"] \
 *   npm run bootstrap:prod
 *
 * Tạo: tài khoản Admin (đổi mật khẩu ở lần đăng nhập đầu), chức danh mặc định + luồng duyệt đã chốt,
 * hạng mục chi phí và 4 biểu mẫu mẫu, mẫu email. Chạy lại an toàn (idempotent). Công ty / phòng ban / người dùng
 * nhập trong Settings (hoặc nhập CSV ở tab Users).
 */
import { randomBytes } from 'node:crypto';
import { pool, query } from './db.js';
import { hashSecret } from './security.js';
import { ensureEmailTemplates } from './mailer.js';

const POSITIONS: [string, string, string, number][] = [
  ['NV', 'Staff', 'Nhân viên', 1], ['CV', 'Specialist', 'Chuyên viên', 2], ['TP', 'Department head', 'Trưởng phòng', 3],
  ['GD', 'Branch director', 'Giám đốc chi nhánh', 4], ['FD', 'Finance director', 'Giám đốc Tài chính', 5], ['CEO', 'Chief executive officer', 'Tổng Giám đốc', 6],
];
const CHAINS: Record<string, string[]> = {
  NV: ['dept_head', 'branch_director', 'chief_accountant'], CV: ['dept_head', 'branch_director', 'chief_accountant'],
  TP: ['branch_director', 'chief_accountant'], GD: ['finance_director', 'ceo'], FD: ['ceo'],
};
const CATEGORIES: [string, string, string][] = [
  ['MH', 'Purchasing / Raw materials', 'Mua hàng / Nguyên vật liệu'], ['DV', 'Outsourced services', 'Dịch vụ thuê ngoài'], ['MKT', 'Marketing & Advertising', 'Marketing & Quảng cáo'],
  ['CTP', 'Travel expenses', 'Công tác phí'], ['VPP', 'Office supplies', 'Văn phòng phẩm'], ['LPL', 'Payroll & Benefits', 'Lương & Phúc lợi'],
  ['BT', 'Repairs & Maintenance', 'Sửa chữa & Bảo trì'], ['MB', 'Premises rent', 'Thuê mặt bằng'], ['DN', 'Utilities', 'Điện nước & Tiện ích'], ['TP', 'Taxes & Fees', 'Thuế & Phí'],
];
const TEMPLATES = [
  { code: 'TT-NCC', name: 'Supplier payment', vi: 'Thanh toán nhà cung cấp', att: true, d: 'Pay an invoice or contract to a supplier or partner.', dv: 'Thanh toán hoá đơn / hợp đồng cho nhà cung cấp, đối tác.',
    fields: [{ key: 'invoice_no', label: 'Invoice number', label_vi: 'Số hoá đơn', type: 'text', required: true }, { key: 'contract_no', label: 'Contract / PO number', label_vi: 'Số hợp đồng / PO', type: 'text', required: false },
      { key: 'payment_method', label: 'Payment method', label_vi: 'Hình thức thanh toán', type: 'select', required: true, options: ['Bank transfer', 'Cash'], options_vi: ['Chuyển khoản', 'Tiền mặt'] }] },
  { code: 'TU', name: 'Advance request', vi: 'Đề nghị tạm ứng', att: false, d: 'Request an advance for planned work.', dv: 'Tạm ứng chi phí cho công việc dự kiến.',
    fields: [{ key: 'reason', label: 'Purpose of the advance', label_vi: 'Mục đích tạm ứng', type: 'textarea', required: true }, { key: 'settle_date', label: 'Expected settlement date', label_vi: 'Ngày dự kiến hoàn ứng', type: 'date', required: true }] },
  { code: 'HU', name: 'Advance settlement', vi: 'Hoàn ứng / Quyết toán tạm ứng', att: true, d: 'Settle a previous advance with supporting documents.', dv: 'Quyết toán khoản đã tạm ứng kèm chứng từ.',
    fields: [{ key: 'advance_ref', label: 'Related advance request', label_vi: 'Phiếu tạm ứng liên quan', type: 'text', required: true },
      { key: 'settle_type', label: 'Settlement result', label_vi: 'Kết quả quyết toán', type: 'select', required: true, options: ['Refund surplus', 'Pay additional', 'Balanced'], options_vi: ['Nộp lại thừa', 'Chi bổ sung', 'Khớp'] }] },
  { code: 'CTP', name: 'Travel expense claim', vi: 'Thanh toán công tác phí', att: true, d: 'Transport, lodging and meals during business trips.', dv: 'Chi phí đi lại, lưu trú, ăn uống khi công tác.',
    fields: [{ key: 'destination', label: 'Destination', label_vi: 'Nơi công tác', type: 'text', required: true }, { key: 'trip_from', label: 'From date', label_vi: 'Từ ngày', type: 'date', required: true }, { key: 'trip_to', label: 'To date', label_vi: 'Đến ngày', type: 'date', required: true }] },
];

const strongPassword = () => {
  const b = randomBytes(18).toString('base64').replace(/[+/=]/g, '').slice(0, 14);
  return `${b}A9!`;
};

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
  if (!email) { console.error('ADMIN_EMAIL is required'); process.exit(1); }
  const name = process.env.ADMIN_NAME ?? 'System Administrator';

  await ensureEmailTemplates();
  for (const [code, en, vi, level] of POSITIONS) {
    await query('INSERT INTO positions (code,name,name_vi,level) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING', [code, en, vi, level]);
  }
  for (const [pos, steps] of Object.entries(CHAINS)) {
    const id = (await query<any>('SELECT id FROM positions WHERE code=$1', [pos]))[0].id;
    let i = 1;
    for (const t of steps) await query('INSERT INTO approval_chain_steps (position_id, step_no, approver_type) VALUES ($1,$2,$3) ON CONFLICT (position_id, step_no) DO NOTHING', [id, i++, t]);
  }
  for (const [code, en, vi] of CATEGORIES) {
    await query('INSERT INTO expense_categories (company_id, code, name, name_vi) VALUES (NULL,$1,$2,$3) ON CONFLICT DO NOTHING', [code, en, vi]);
  }
  for (const t of TEMPLATES) {
    await query('INSERT INTO form_templates (code,name,name_vi,description,description_vi,fields,require_attachment) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (code) DO NOTHING',
      [t.code, t.name, t.vi, t.d, t.dv, JSON.stringify(t.fields), t.att]);
  }
  if (process.env.COMPANY_CODE && process.env.COMPANY_NAME) {
    await query('INSERT INTO companies (code,name,name_vi) VALUES ($1,$2,$3) ON CONFLICT (code) DO NOTHING', [process.env.COMPANY_CODE, process.env.COMPANY_NAME, process.env.COMPANY_NAME_VI ?? null]);
  }

  const exists = await query('SELECT 1 FROM users WHERE email=$1', [email]);
  if (exists.length) {
    console.log(`Admin ${email} already exists. Catalogs verified. Nothing else to do.`);
  } else {
    const generated = !process.env.ADMIN_PASSWORD;
    const password = process.env.ADMIN_PASSWORD ?? strongPassword();
    if (password.length < 8) { console.error('ADMIN_PASSWORD must be at least 8 characters'); process.exit(1); }
    await query(`INSERT INTO users (email, full_name, password_hash, is_admin, must_change_pw, lang) VALUES ($1,$2,$3,TRUE,TRUE,'en')`, [email, name, await hashSecret(password)]);
    console.log(`\nAdmin created: ${email}`);
    if (generated) console.log(`Temporary password (shown once): ${password}`);
    console.log('Sign in, change the password and set your PIN from Account → PIN.\n');
  }
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
