/**
 * Dữ liệu demo. Chạy: npm run seed            (chỉ khi DB còn trống)
 *                     npm run seed -- --reset (xoá sạch rồi nạp lại - CHỈ dùng khi dev)
 * Tất cả tài khoản demo: mật khẩu  Mega@2026  |  PIN  123456
 */
import { pool, query } from './db.js';
import { hashSecret } from './security.js';

const RESET = process.argv.includes('--reset');
const DEMO_PASSWORD = 'Mega@2026';
const DEMO_PIN = '123456';

const COMPANIES = [
  { code: 'HCM', name: 'MEGA We Care - Chi nhánh TP. Hồ Chí Minh', address: 'TP. Hồ Chí Minh' },
  { code: 'HN', name: 'MEGA We Care - Chi nhánh Hà Nội', address: 'Hà Nội' },
  { code: 'DN', name: 'MEGA We Care - Chi nhánh Đà Nẵng', address: 'Đà Nẵng' },
  { code: 'CT', name: 'MEGA We Care - Chi nhánh Cần Thơ', address: 'Cần Thơ' },
  { code: 'HP', name: 'MEGA We Care - Chi nhánh Hải Phòng', address: 'Hải Phòng' },
];
const DEPARTMENTS = [
  ['KD', 'Kinh doanh'], ['MKT', 'Marketing'], ['KT', 'Kế toán'], ['NS', 'Nhân sự'],
  ['KV', 'Kho vận'], ['IT', 'Công nghệ thông tin'], ['HC', 'Hành chính'],
];
const POSITIONS = [
  ['NV', 'Nhân viên', 1], ['CV', 'Chuyên viên', 2], ['TP', 'Trưởng phòng', 3],
  ['GD', 'Giám đốc chi nhánh', 4], ['FD', 'Giám đốc Tài chính', 5], ['CEO', 'Tổng Giám đốc', 6],
] as const;
const CATEGORIES = [
  ['MH', 'Mua hàng / Nguyên vật liệu'], ['DV', 'Dịch vụ thuê ngoài'], ['MKT', 'Marketing & Quảng cáo'],
  ['CTP', 'Công tác phí'], ['VPP', 'Văn phòng phẩm'], ['LPL', 'Lương & Phúc lợi'],
  ['BT', 'Sửa chữa & Bảo trì'], ['MB', 'Thuê mặt bằng'], ['DN', 'Điện nước & Tiện ích'], ['TP', 'Thuế & Phí'],
];

const TEMPLATES = [
  {
    code: 'TT-NCC', name: 'Thanh toán nhà cung cấp', require_attachment: true,
    description: 'Thanh toán hoá đơn / hợp đồng cho nhà cung cấp, đối tác.',
    fields: [
      { key: 'invoice_no', label: 'Số hoá đơn', type: 'text', required: true },
      { key: 'contract_no', label: 'Số hợp đồng / PO', type: 'text', required: false },
      { key: 'payment_method', label: 'Hình thức thanh toán', type: 'select', required: true, options: ['Chuyển khoản', 'Tiền mặt'] },
    ],
  },
  {
    code: 'TU', name: 'Đề nghị tạm ứng', require_attachment: false,
    description: 'Tạm ứng chi phí cho công việc dự kiến.',
    fields: [
      { key: 'reason', label: 'Mục đích tạm ứng', type: 'textarea', required: true },
      { key: 'settle_date', label: 'Ngày dự kiến hoàn ứng', type: 'date', required: true },
    ],
  },
  {
    code: 'HU', name: 'Hoàn ứng / Quyết toán tạm ứng', require_attachment: true,
    description: 'Quyết toán khoản đã tạm ứng kèm chứng từ.',
    fields: [
      { key: 'advance_ref', label: 'Phiếu tạm ứng liên quan', type: 'text', required: true },
      { key: 'settle_type', label: 'Kết quả quyết toán', type: 'select', required: true, options: ['Nộp lại thừa', 'Chi bổ sung', 'Khớp'] },
    ],
  },
  {
    code: 'CTP', name: 'Thanh toán công tác phí', require_attachment: true,
    description: 'Chi phí đi lại, lưu trú, ăn uống khi công tác.',
    fields: [
      { key: 'destination', label: 'Nơi công tác', type: 'text', required: true },
      { key: 'trip_from', label: 'Từ ngày', type: 'date', required: true },
      { key: 'trip_to', label: 'Đến ngày', type: 'date', required: true },
    ],
  },
];

async function main() {
  const existing = await query('SELECT count(*)::int AS n FROM companies');
  if (existing[0].n > 0) {
    if (!RESET) {
      console.log('DB đã có dữ liệu. Dùng --reset để nạp lại (sẽ xoá sạch dữ liệu).');
      await pool.end();
      return;
    }
    await query(
      `TRUNCATE audit_logs, request_events, attachments, request_lines, payment_requests, code_counters,
                form_templates, expense_categories, user_companies, users, positions, departments, companies RESTART IDENTITY CASCADE`,
    );
  }

  const pwHash = await hashSecret(DEMO_PASSWORD);
  const pinHash = await hashSecret(DEMO_PIN);

  const companyIds: Record<string, number> = {};
  for (const c of COMPANIES) {
    const r = await query('INSERT INTO companies (code,name,address) VALUES ($1,$2,$3) RETURNING id', [c.code, c.name, c.address]);
    companyIds[c.code] = r[0].id;
  }
  const deptIds: Record<string, Record<string, number>> = {};
  for (const c of COMPANIES) {
    deptIds[c.code] = {};
    for (const [code, name] of DEPARTMENTS) {
      const r = await query('INSERT INTO departments (company_id,code,name) VALUES ($1,$2,$3) RETURNING id', [companyIds[c.code], code, name]);
      deptIds[c.code][code] = r[0].id;
    }
  }
  const posIds: Record<string, number> = {};
  for (const [code, name, level] of POSITIONS) {
    const r = await query('INSERT INTO positions (code,name,level) VALUES ($1,$2,$3) RETURNING id', [code, name, level]);
    posIds[code] = r[0].id;
  }
  const catIds: number[] = [];
  for (const [code, name] of CATEGORIES) {
    const r = await query('INSERT INTO expense_categories (code,name) VALUES ($1,$2) RETURNING id', [code, name]);
    catIds.push(r[0].id);
  }
  const tplIds: number[] = [];
  for (const t of TEMPLATES) {
    const r = await query(
      'INSERT INTO form_templates (code,name,description,fields,require_attachment) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [t.code, t.name, t.description, JSON.stringify(t.fields), t.require_attachment],
    );
    tplIds.push(r[0].id);
  }

  async function addUser(email: string, fullName: string, opts: {
    pos?: string; company?: string; dept?: string; admin?: boolean; roles?: [string, string][];
  }) {
    const r = await query(
      `INSERT INTO users (email, full_name, password_hash, pin_hash, position_id, department_id, home_company_id, is_admin)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [
        email, fullName, pwHash, pinHash,
        opts.pos ? posIds[opts.pos] : null,
        opts.company && opts.dept ? deptIds[opts.company][opts.dept] : null,
        opts.company ? companyIds[opts.company] : null,
        !!opts.admin,
      ],
    );
    for (const [co, role] of opts.roles ?? []) {
      await query('INSERT INTO user_companies (user_id,company_id,role) VALUES ($1,$2,$3)', [r[0].id, companyIds[co], role]);
    }
    return r[0].id as number;
  }

  await addUser('admin@mega.vn', 'Quản trị hệ thống', { admin: true });
  await addUser('ceo@mega.vn', 'Nguyễn Minh Quân', { pos: 'CEO', roles: COMPANIES.map((c) => [c.code, 'ceo']) });
  await addUser('fd@mega.vn', 'Trần Thị Thu Hà', { pos: 'FD', roles: COMPANIES.map((c) => [c.code, 'finance_director']) });

  const requesters: Record<string, number[]> = {};
  const lower = (s: string) => s.toLowerCase();
  for (const c of COMPANIES) {
    const k = lower(c.code);
    const co = c.code;
    await addUser(`gd.${k}@mega.vn`, `Giám đốc ${c.address}`, { pos: 'GD', company: co, dept: 'HC', roles: [[co, 'approver']] });
    await addUser(`tp.kd.${k}@mega.vn`, `Lê Văn Hùng (TP Kinh doanh ${co})`, { pos: 'TP', company: co, dept: 'KD', roles: [[co, 'approver']] });
    await addUser(`tp.mkt.${k}@mega.vn`, `Phạm Thị Lan (TP Marketing ${co})`, { pos: 'TP', company: co, dept: 'MKT', roles: [[co, 'approver']] });
    await addUser(`ktt.${k}@mega.vn`, `Võ Thị Mai (Kế toán trưởng ${co})`, { pos: 'TP', company: co, dept: 'KT', roles: [[co, 'chief_accountant'], [co, 'approver']] });
    await addUser(`kt1.${k}@mega.vn`, `Đỗ Thanh Tâm (Kế toán ${co})`, { pos: 'CV', company: co, dept: 'KT', roles: [[co, 'accountant']] });
    await addUser(`kt2.${k}@mega.vn`, `Hoàng Gia Bảo (Kế toán ${co})`, { pos: 'CV', company: co, dept: 'KT', roles: [[co, 'accountant']] });
    requesters[co] = [];
    const reqs: [string, string, string, string][] = [
      ['nv.kd1', 'Nguyễn Văn An', 'NV', 'KD'], ['nv.kd2', 'Trần Thị Bích', 'NV', 'KD'],
      ['nv.mkt', 'Lý Minh Châu', 'CV', 'MKT'], ['nv.kv', 'Phan Quốc Dũng', 'NV', 'KV'],
    ];
    for (const [u, name, pos, dept] of reqs) {
      requesters[co].push(await addUser(`${u}.${k}@mega.vn`, `${name} (${co})`, { pos, company: co, dept, roles: [[co, 'requester']] }));
    }
  }

  // Vài phiếu mẫu cho chi nhánh HCM (Phase 3 sẽ nạp dữ liệu lớn cho dashboard)
  const co = 'HCM';
  const samples = [
    { title: 'Thanh toán hoá đơn in ấn tờ rơi đợt 11', payee: 'Công ty TNHH In Ấn Sài Gòn', amount: 18_500_000, status: 'draft', tpl: 0 },
    { title: 'Thanh toán tiền thuê kho tháng 11', payee: 'Công ty CP Kho vận Tân Bình', amount: 96_000_000, status: 'pending', tpl: 0 },
    { title: 'Tạm ứng công tác Cần Thơ - hội nghị khách hàng', payee: 'Nguyễn Văn An', amount: 12_000_000, status: 'pending', tpl: 1 },
    { title: 'Thanh toán quảng cáo Facebook tháng 10', payee: 'Công ty TNHH Digital Việt', amount: 45_000_000, status: 'returned', tpl: 0 },
    { title: 'Thanh toán sửa chữa máy lạnh văn phòng', payee: 'Cơ điện lạnh Phú Thịnh', amount: 7_800_000, status: 'rejected', tpl: 0 },
  ];
  let seq = 0;
  for (const s of samples) {
    const requester = requesters[co][seq % requesters[co].length];
    const code = s.status === 'draft' ? null : `${co}-2026-${String(++seq).padStart(5, '0')}`;
    const r = await query(
      `INSERT INTO payment_requests (code, company_id, template_id, requester_id, department_id, title, payee_name, total_amount,
          status, current_step, submitted_at, form_data)
       VALUES ($1,$2,$3,$4,(SELECT department_id FROM users WHERE id=$4),$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [
        code, companyIds[co], tplIds[s.tpl], requester, s.title, s.payee, s.amount, s.status,
        s.status === 'pending' ? 1 : 0, s.status === 'draft' ? null : new Date(Date.now() - 86400000 * 2),
        JSON.stringify(s.tpl === 0 ? { invoice_no: `HD-${1000 + seq}`, payment_method: 'Chuyển khoản' } : { reason: s.title, settle_date: '2026-12-15' }),
      ],
    );
    await query('INSERT INTO request_lines (request_id, category_id, description, amount, vat_rate) VALUES ($1,$2,$3,$4,0)', [
      r[0].id, catIds[seq % catIds.length], s.title, s.amount,
    ]);
    await query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round) VALUES ($1,$2,'created',NULL,'draft',1)`, [r[0].id, requester]);
    if (s.status !== 'draft') {
      await query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round, step) VALUES ($1,$2,'submitted','draft','pending',1,1)`, [r[0].id, requester]);
    }
    if (s.status === 'returned' || s.status === 'rejected') {
      await query(
        `INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round, note) VALUES ($1,(SELECT id FROM users WHERE email='tp.kd.hcm@mega.vn'),$2,'pending',$3,1,$4)`,
        [r[0].id, s.status, s.status, s.status === 'returned' ? 'Thiếu bảng báo giá, vui lòng bổ sung.' : 'Chưa có trong kế hoạch chi quý này.'],
      );
    }
  }
  await query(`INSERT INTO code_counters (company_id, year, seq) VALUES ($1, 2026, $2)`, [companyIds[co], seq]);

  console.log(`Seed xong: ${COMPANIES.length} chi nhánh, ${(await query('SELECT count(*)::int AS n FROM users'))[0].n} người dùng.`);
  console.log(`Tài khoản demo: admin@mega.vn / ceo@mega.vn / fd@mega.vn / nv.kd1.hcm@mega.vn ...  Mật khẩu: ${DEMO_PASSWORD}  PIN: ${DEMO_PIN}`);
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
