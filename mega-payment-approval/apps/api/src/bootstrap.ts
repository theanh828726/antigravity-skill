/**
 * Khởi tạo hệ thống THẬT (không có dữ liệu demo). Chạy một lần sau `migrate`:
 *
 *   ADMIN_EMAIL=it@your-company.vn ADMIN_NAME="IT Admin" [ADMIN_PASSWORD=...] \
 *   [COMPANY_CODE=HCM COMPANY_NAME="MEGA We Care - Ho Chi Minh" COMPANY_NAME_VI="MEGA We Care - TP. Hồ Chí Minh"] \
 *   npm run bootstrap:prod
 *
 * Tạo: tài khoản Admin (đổi mật khẩu ở lần đăng nhập đầu), chức danh mặc định + luồng duyệt đã chốt,
 * hạng mục chi phí, biểu mẫu "Giấy đề nghị thanh toán" (Đông Á), 3 công ty (Mega, Đông Á, Maxxcare), mẫu email. Chạy lại an toàn (idempotent). Công ty / phòng ban / người dùng
 * nhập trong Settings (hoặc nhập CSV ở tab Users).
 */
import { randomBytes } from 'node:crypto';
import { pool, query } from './db.js';
import { hashSecret } from './security.js';
import { ensureEmailTemplates } from './mailer.js';
import { CATEGORIES, CHAINS, COMPANIES, POSITIONS, TEMPLATES } from './defaults.js';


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
      [t.code, t.name, t.vi, t.description, t.description_vi, JSON.stringify(t.fields), t.require_attachment]);
  }
  // Companies: the three agreed defaults, plus any extra from COMPANY_CODE / COMPANY_NAME (more can be added in Settings)
  for (const c of COMPANIES) await query('INSERT INTO companies (code,name,name_vi,address) VALUES ($1,$2,$3,$4) ON CONFLICT (code) DO NOTHING', [c.code, c.name, c.vi, c.address]);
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
