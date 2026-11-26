/**
 * Demo data. Run: npm run seed             (only when the DB is empty)
 *                 npm run seed -- --reset   (wipes everything, then reseeds. DEV ONLY)
 * All demo accounts: password  Mega@2026  |  PIN  123456
 */
import { pool, query } from './db.js';
import { hashSecret } from './security.js';
import { ensureEmailTemplates } from './mailer.js';
import { decide, startWorkflow, type ApproverType } from './workflow.js';

const RESET = process.argv.includes('--reset');
const DEMO_PASSWORD = 'Mega@2026';
const DEMO_PIN = '123456';
const db: any = pool;

const COMPANIES = [
  { code: 'HCM', name: 'MEGA We Care – Ho Chi Minh Branch', vi: 'MEGA We Care – Chi nhánh TP. Hồ Chí Minh', address: 'Ho Chi Minh City' },
  { code: 'HN', name: 'MEGA We Care – Hanoi Branch', vi: 'MEGA We Care – Chi nhánh Hà Nội', address: 'Hanoi' },
  { code: 'DN', name: 'MEGA We Care – Da Nang Branch', vi: 'MEGA We Care – Chi nhánh Đà Nẵng', address: 'Da Nang' },
  { code: 'CT', name: 'MEGA We Care – Can Tho Branch', vi: 'MEGA We Care – Chi nhánh Cần Thơ', address: 'Can Tho' },
  { code: 'HP', name: 'MEGA We Care – Hai Phong Branch', vi: 'MEGA We Care – Chi nhánh Hải Phòng', address: 'Hai Phong' },
];
const DEPARTMENTS: [string, string, string][] = [
  ['KD', 'Sales', 'Kinh doanh'], ['MKT', 'Marketing', 'Marketing'], ['KT', 'Accounting', 'Kế toán'], ['NS', 'Human Resources', 'Nhân sự'],
  ['KV', 'Logistics', 'Kho vận'], ['IT', 'Information Technology', 'Công nghệ thông tin'], ['HC', 'Administration', 'Hành chính'],
];
const POSITIONS: [string, string, string, number][] = [
  ['NV', 'Staff', 'Nhân viên', 1], ['CV', 'Specialist', 'Chuyên viên', 2], ['TP', 'Department head', 'Trưởng phòng', 3],
  ['GD', 'Branch director', 'Giám đốc chi nhánh', 4], ['FD', 'Finance director', 'Giám đốc Tài chính', 5], ['CEO', 'Chief executive officer', 'Tổng Giám đốc', 6],
];
// Luồng duyệt theo chức danh người đề nghị (đã chốt với anh)
const CHAINS: Record<string, ApproverType[]> = {
  NV: ['dept_head', 'branch_director', 'chief_accountant'],
  CV: ['dept_head', 'branch_director', 'chief_accountant'],
  TP: ['branch_director', 'chief_accountant'],
  GD: ['finance_director', 'ceo'],
  FD: ['ceo'],
};
const CATEGORIES: [string, string, string][] = [
  ['MH', 'Purchasing / Raw materials', 'Mua hàng / Nguyên vật liệu'], ['DV', 'Outsourced services', 'Dịch vụ thuê ngoài'],
  ['MKT', 'Marketing & Advertising', 'Marketing & Quảng cáo'], ['CTP', 'Travel expenses', 'Công tác phí'],
  ['VPP', 'Office supplies', 'Văn phòng phẩm'], ['LPL', 'Payroll & Benefits', 'Lương & Phúc lợi'],
  ['BT', 'Repairs & Maintenance', 'Sửa chữa & Bảo trì'], ['MB', 'Premises rent', 'Thuê mặt bằng'],
  ['DN', 'Utilities', 'Điện nước & Tiện ích'], ['TP', 'Taxes & Fees', 'Thuế & Phí'],
];
const TEMPLATES = [
  {
    code: 'TT-NCC', name: 'Supplier payment', vi: 'Thanh toán nhà cung cấp', require_attachment: true,
    description: 'Pay an invoice or contract to a supplier or partner.', description_vi: 'Thanh toán hoá đơn / hợp đồng cho nhà cung cấp, đối tác.',
    fields: [
      { key: 'invoice_no', label: 'Invoice number', label_vi: 'Số hoá đơn', type: 'text', required: true },
      { key: 'contract_no', label: 'Contract / PO number', label_vi: 'Số hợp đồng / PO', type: 'text', required: false },
      { key: 'payment_method', label: 'Payment method', label_vi: 'Hình thức thanh toán', type: 'select', required: true, options: ['Bank transfer', 'Cash'], options_vi: ['Chuyển khoản', 'Tiền mặt'] },
    ],
  },
  {
    code: 'TU', name: 'Advance request', vi: 'Đề nghị tạm ứng', require_attachment: false,
    description: 'Request an advance for planned work.', description_vi: 'Tạm ứng chi phí cho công việc dự kiến.',
    fields: [
      { key: 'reason', label: 'Purpose of the advance', label_vi: 'Mục đích tạm ứng', type: 'textarea', required: true },
      { key: 'settle_date', label: 'Expected settlement date', label_vi: 'Ngày dự kiến hoàn ứng', type: 'date', required: true },
    ],
  },
  {
    code: 'HU', name: 'Advance settlement', vi: 'Hoàn ứng / Quyết toán tạm ứng', require_attachment: true,
    description: 'Settle a previous advance with supporting documents.', description_vi: 'Quyết toán khoản đã tạm ứng kèm chứng từ.',
    fields: [
      { key: 'advance_ref', label: 'Related advance request', label_vi: 'Phiếu tạm ứng liên quan', type: 'text', required: true },
      { key: 'settle_type', label: 'Settlement result', label_vi: 'Kết quả quyết toán', type: 'select', required: true, options: ['Refund surplus', 'Pay additional', 'Balanced'], options_vi: ['Nộp lại thừa', 'Chi bổ sung', 'Khớp'] },
    ],
  },
  {
    code: 'CTP', name: 'Travel expense claim', vi: 'Thanh toán công tác phí', require_attachment: true,
    description: 'Transport, lodging and meals during business trips.', description_vi: 'Chi phí đi lại, lưu trú, ăn uống khi công tác.',
    fields: [
      { key: 'destination', label: 'Destination', label_vi: 'Nơi công tác', type: 'text', required: true },
      { key: 'trip_from', label: 'From date', label_vi: 'Từ ngày', type: 'date', required: true },
      { key: 'trip_to', label: 'To date', label_vi: 'Đến ngày', type: 'date', required: true },
    ],
  },
];

async function main() {
  const existing = await query('SELECT count(*)::int AS n FROM companies');
  if (existing[0].n > 0) {
    if (!RESET) {
      console.log('Database already has data. Use --reset to reseed (wipes all data).');
      await pool.end();
      return;
    }
    await query(
      `TRUNCATE email_logs, delegations, request_steps, approval_chain_steps, audit_logs, request_events, attachments, request_lines,
                payment_requests, code_counters, form_templates, expense_categories, user_companies, users, positions, departments, companies
       RESTART IDENTITY CASCADE`,
    );
  }
  await ensureEmailTemplates();

  const pwHash = await hashSecret(DEMO_PASSWORD);
  const pinHash = await hashSecret(DEMO_PIN);

  const companyIds: Record<string, number> = {};
  for (const c of COMPANIES) {
    const r = await query('INSERT INTO companies (code,name,name_vi,address) VALUES ($1,$2,$3,$4) RETURNING id', [c.code, c.name, c.vi, c.address]);
    companyIds[c.code] = r[0].id;
  }
  const deptIds: Record<string, Record<string, number>> = {};
  for (const c of COMPANIES) {
    deptIds[c.code] = {};
    for (const [code, en, vi] of DEPARTMENTS) {
      const r = await query('INSERT INTO departments (company_id,code,name,name_vi) VALUES ($1,$2,$3,$4) RETURNING id', [companyIds[c.code], code, en, vi]);
      deptIds[c.code][code] = r[0].id;
    }
  }
  const posIds: Record<string, number> = {};
  for (const [code, en, vi, level] of POSITIONS) {
    const r = await query('INSERT INTO positions (code,name,name_vi,level) VALUES ($1,$2,$3,$4) RETURNING id', [code, en, vi, level]);
    posIds[code] = r[0].id;
  }
  for (const [pos, steps] of Object.entries(CHAINS)) {
    let i = 1;
    for (const t of steps) await query('INSERT INTO approval_chain_steps (position_id, step_no, approver_type) VALUES ($1,$2,$3)', [posIds[pos], i++, t]);
  }
  const catIds: number[] = [];
  for (const [code, en, vi] of CATEGORIES) {
    const r = await query('INSERT INTO expense_categories (code,name,name_vi) VALUES ($1,$2,$3) RETURNING id', [code, en, vi]);
    catIds.push(r[0].id);
  }
  const tplIds: number[] = [];
  for (const t of TEMPLATES) {
    const r = await query(
      'INSERT INTO form_templates (code,name,name_vi,description,description_vi,fields,require_attachment) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [t.code, t.name, t.vi, t.description, t.description_vi, JSON.stringify(t.fields), t.require_attachment],
    );
    tplIds.push(r[0].id);
  }

  async function addUser(email: string, fullName: string, opts: { pos?: string; company?: string; dept?: string; admin?: boolean; lang?: 'en' | 'vi'; roles?: [string, string][] }) {
    const r = await query(
      `INSERT INTO users (email, full_name, password_hash, pin_hash, position_id, department_id, home_company_id, is_admin, lang)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [email, fullName, pwHash, pinHash, opts.pos ? posIds[opts.pos] : null, opts.company && opts.dept ? deptIds[opts.company][opts.dept] : null,
        opts.company ? companyIds[opts.company] : null, !!opts.admin, opts.lang ?? 'en'],
    );
    for (const [co, role] of opts.roles ?? []) {
      await query('INSERT INTO user_companies (user_id,company_id,role) VALUES ($1,$2,$3)', [r[0].id, companyIds[co], role]);
    }
    return r[0].id as number;
  }

  await addUser('admin@mega.vn', 'System Administrator', { admin: true });
  await addUser('ceo@mega.vn', 'Nguyễn Minh Quân', { pos: 'CEO', lang: 'vi', roles: COMPANIES.map((c) => [c.code, 'ceo']) });
  await addUser('fd@mega.vn', 'Trần Thị Thu Hà', { pos: 'FD', roles: COMPANIES.map((c) => [c.code, 'finance_director']) });

  const U: Record<string, Record<string, number>> = {};
  for (const c of COMPANIES) {
    const k = c.code.toLowerCase();
    const co = c.code;
    U[co] = {};
    U[co].gd = await addUser(`gd.${k}@mega.vn`, `Branch Director ${c.address}`, { pos: 'GD', company: co, dept: 'HC', roles: [[co, 'branch_director']] });
    U[co].tpkd = await addUser(`tp.kd.${k}@mega.vn`, `Lê Văn Hùng (Sales head ${co})`, { pos: 'TP', company: co, dept: 'KD', roles: [[co, 'approver']] });
    U[co].tpmkt = await addUser(`tp.mkt.${k}@mega.vn`, `Phạm Thị Lan (Marketing head ${co})`, { pos: 'TP', company: co, dept: 'MKT', roles: [[co, 'approver']] });
    U[co].tpkv = await addUser(`tp.kv.${k}@mega.vn`, `Ngô Thanh Sơn (Logistics head ${co})`, { pos: 'TP', company: co, dept: 'KV', roles: [[co, 'approver']] });
    U[co].tpit = await addUser(`tp.it.${k}@mega.vn`, `Vũ Hải Đăng (IT head ${co})`, { pos: 'TP', company: co, dept: 'IT', roles: [[co, 'approver']] });
    U[co].tphc = await addUser(`tp.hc.${k}@mega.vn`, `Trịnh Quang Huy (Admin head ${co})`, { pos: 'TP', company: co, dept: 'HC', roles: [[co, 'approver']] });
    U[co].tpns = await addUser(`tp.ns.${k}@mega.vn`, `Lâm Bích Ngọc (HR head ${co})`, { pos: 'TP', company: co, dept: 'NS', roles: [[co, 'approver']] });
    U[co].ktt = await addUser(`ktt.${k}@mega.vn`, `Võ Thị Mai (Chief accountant ${co})`, { pos: 'TP', company: co, dept: 'KT', lang: 'vi', roles: [[co, 'chief_accountant']] });
    U[co].kt1 = await addUser(`kt1.${k}@mega.vn`, `Đỗ Thanh Tâm (Accountant ${co})`, { pos: 'CV', company: co, dept: 'KT', roles: [[co, 'accountant']] });
    U[co].kt2 = await addUser(`kt2.${k}@mega.vn`, `Hoàng Gia Bảo (Accountant ${co})`, { pos: 'CV', company: co, dept: 'KT', roles: [[co, 'accountant']] });
    const reqs: [string, string, string, string, string][] = [
      ['nv.kd1', 'kd1', 'Nguyễn Văn An', 'NV', 'KD'], ['nv.kd2', 'kd2', 'Trần Thị Bích', 'NV', 'KD'],
      ['nv.mkt', 'mkt', 'Lý Minh Châu', 'CV', 'MKT'], ['nv.kv', 'kv', 'Phan Quốc Dũng', 'NV', 'KV'],
      ['nv.it', 'it', 'Hoàng Anh Tuấn', 'NV', 'IT'], ['nv.hc', 'hc', 'Bùi Thu Hà', 'NV', 'HC'], ['nv.ns', 'ns', 'Đặng Mỹ Linh', 'NV', 'NS'],
    ];
    for (const [u, key, name, pos, dept] of reqs) U[co][key] = await addUser(`${u}.${k}@mega.vn`, `${name} (${co})`, { pos, company: co, dept, roles: [[co, 'requester']] });
  }

  // ----- Phiếu mẫu chạy qua engine workflow thật (chi nhánh HCM) -----
  const co = 'HCM';
  const cid = companyIds[co];
  let seq = 0;
  async function sample(o: { title: string; payee: string; amount: number; tpl: number; by: string; cat: number; attach?: boolean }) {
    const requester = U[co][o.by];
    const code = `${co}-2026-${String(++seq).padStart(5, '0')}`;
    const r = await query(
      `INSERT INTO payment_requests (code, company_id, template_id, requester_id, department_id, title, payee_name, total_amount, status, current_step, submitted_at, form_data)
       VALUES ($1,$2,$3,$4,(SELECT department_id FROM users WHERE id=$4),$5,$6,$7,'pending',1,now() - interval '3 days',$8) RETURNING id`,
      [code, cid, tplIds[o.tpl], requester, o.title, o.payee, o.amount,
        JSON.stringify(o.tpl === 0 ? { invoice_no: `INV-${1000 + seq}`, payment_method: 'Bank transfer' } : { reason: o.title, settle_date: '2026-12-15' })],
    );
    const id = r[0].id as number;
    await query('INSERT INTO request_lines (request_id, category_id, description, amount, vat_rate) VALUES ($1,$2,$3,$4,0)', [id, catIds[o.cat], o.title, o.amount]);
    await query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round) VALUES ($1,$2,'created',NULL,'draft',1)`, [id, requester]);
    await query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round, step) VALUES ($1,$2,'submitted','draft','pending',1,1)`, [id, requester]);
    await startWorkflow(db, id);
    return id;
  }
  const act = (id: number, who: string, action: 'approve' | 'return' | 'reject', note: string | null = null) => decide(db, id, U[co][who], action, note, false);

  // 1) bản nháp
  const draft = await query(
    `INSERT INTO payment_requests (company_id, template_id, requester_id, department_id, title, payee_name, total_amount, status)
     VALUES ($1,$2,$3,(SELECT department_id FROM users WHERE id=$3),'Flyer printing – batch 11','Saigon Printing Co., Ltd',18500000,'draft') RETURNING id`, [cid, tplIds[0], U[co].kd1]);
  await query('INSERT INTO request_lines (request_id, category_id, description, amount) VALUES ($1,$2,$3,18500000)', [draft[0].id, catIds[2], 'Flyer printing – batch 11']);
  await query(`INSERT INTO request_events (request_id, actor_id, action, to_status, round) VALUES ($1,$2,'created','draft',1)`, [draft[0].id, U[co].kd1]);
  // 2) chờ Trưởng phòng
  await sample({ title: 'Warehouse rent – November', payee: 'Tan Binh Logistics JSC', amount: 96000000, tpl: 0, by: 'kv', cat: 7 });
  await sample({ title: 'Customer conference trip to Can Tho – advance', payee: 'Nguyễn Văn An', amount: 12000000, tpl: 1, by: 'kd1', cat: 3 });
  // 3) chờ Giám đốc chi nhánh
  const s3 = await sample({ title: 'Facebook advertising – October', payee: 'Digital Viet Co., Ltd', amount: 45000000, tpl: 0, by: 'mkt', cat: 2 });
  await act(s3, 'tpmkt', 'approve', 'Within the marketing plan.');
  // 4) chờ Kế toán trưởng
  const s4 = await sample({ title: 'Office air-conditioner repair', payee: 'Phu Thinh Refrigeration', amount: 7800000, tpl: 0, by: 'kd2', cat: 6 });
  await act(s4, 'tpkd', 'approve'); await act(s4, 'gd', 'approve', 'OK.');
  // 5) bị trả lại / bị từ chối
  const s5 = await sample({ title: 'Trade-show booth design', payee: 'Creative Studio X', amount: 32000000, tpl: 0, by: 'mkt', cat: 1 });
  await act(s5, 'tpmkt', 'return', 'The quotation is missing. Please attach it and resubmit.');
  const s6 = await sample({ title: 'Team-building event deposit', payee: 'Sunrise Travel', amount: 60000000, tpl: 0, by: 'kv', cat: 1 });
  await act(s6, 'tpkv', 'reject', 'Not in this quarter\'s budget plan.');
  // 6) đã duyệt xong, chờ kế toán xử lý
  const s7 = await sample({ title: 'Software licences – annual renewal', payee: 'Cloud Soft Vietnam', amount: 128000000, tpl: 0, by: 'kd1', cat: 1 });
  await act(s7, 'tpkd', 'approve'); await act(s7, 'gd', 'approve'); await act(s7, 'ktt', 'approve', 'Approved for payment.');
  // 7) đã chi
  const s8 = await sample({ title: 'Courier services – Q3', payee: 'Fast Delivery Express', amount: 21500000, tpl: 0, by: 'kv', cat: 1 });
  await act(s8, 'tpkv', 'approve'); await act(s8, 'gd', 'approve'); await act(s8, 'ktt', 'approve');
  await query(`UPDATE payment_requests SET status='paid', paid_at=now() - interval '1 day', paid_by=$2, accountant_id=$2, voucher_no='PC-2026-0412', completed_at=now() WHERE id=$1`, [s8, U[co].kt1]);
  await query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, round, note) VALUES ($1,$2,'paid','approved','paid',1,'PC-2026-0412')`, [s8, U[co].kt1]);


  // ===== Dữ liệu demo lớn: ~620 phiếu / 6 tháng, mô phỏng theo luồng duyệt thật =====
  let rs = 20260101;
  const rnd = () => { rs |= 0; rs = (rs + 0x6d2b79f5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const wpick = <T,>(a: [T, number][]) => { let r = rnd() * a.reduce((s, x) => s + x[1], 0); for (const [v, w] of a) { if ((r -= w) <= 0) return v; } return a[0][0]; };
  const expo = (mean: number) => -Math.log(1 - rnd()) * mean;
  const HOURS = 3600_000;
  const KEY_DEPT: Record<string, string> = { kd1: 'KD', kd2: 'KD', mkt: 'MKT', kv: 'KV', it: 'IT', hc: 'HC', ns: 'NS' };
  const HEAD_KEY: Record<string, string> = { KD: 'tpkd', MKT: 'tpmkt', KV: 'tpkv', IT: 'tpit', HC: 'tphc', NS: 'tpns' };
  const DEPT_CATS: Record<string, [number, number][]> = {
    KD: [[3, 4], [2, 3], [1, 2], [4, 1]], MKT: [[2, 6], [1, 3], [3, 1]], KV: [[1, 4], [6, 3], [7, 2], [0, 2], [8, 1]],
    IT: [[0, 4], [1, 4], [4, 1]], HC: [[4, 3], [8, 3], [7, 2], [6, 2]], NS: [[5, 5], [1, 2], [3, 1]],
  };
  const RANGE: [number, number][] = [[15, 250], [5, 80], [10, 150], [2, 40], [1, 15], [20, 300], [3, 60], [30, 120], [2, 30], [5, 50]];
  const TITLE: string[][] = [
    ['Raw material purchase', 'Packaging supplies', 'Laboratory consumables'], ['Outsourced services', 'Consulting fee', 'Logistics service'],
    ['Online advertising', 'Event sponsorship', 'Promotional materials'], ['Business trip expenses', 'Customer visit travel', 'Training trip'],
    ['Office supplies', 'Stationery order', 'Printing'], ['Payroll supplement', 'Staff welfare', 'Team activity'],
    ['Equipment repair', 'Facility maintenance', 'Air-conditioning service'], ['Premises rent', 'Warehouse rent'], ['Electricity & water', 'Internet & phone'], ['License fee', 'Tax payment'],
  ];
  const PAYEE = ['An Phat Trading', 'Viet Hung Co., Ltd', 'Saigon Supplies JSC', 'Hoang Long Services', 'Sunrise Media', 'Delta Logistics', 'Phu Thinh Engineering', 'Green Office', 'Minh Anh Consulting', 'Thanh Cong Print', 'Pacific Travel', 'Bright Tech Vietnam'];
  const SLOW = (mean: number, p: number, slowMean: number) => 0.5 + expo(mean) + (rnd() < p ? expo(slowMean) : 0);
  const HRS: Record<string, () => number> = {
    dept_head: () => SLOW(5, 0.12, 48), branch_director: () => SLOW(11, 0.10, 60), chief_accountant: () => SLOW(8, 0.08, 40),
  };
  const FAIL: Record<string, number> = { dept_head: 0.06, branch_director: 0.035, chief_accountant: 0.025 };
  const chiefKey = 'ktt', gdKey = 'gd';
  const cnt: Record<string, number> = { HCM: seq, HN: 0, DN: 0, CT: 0, HP: 0 };
  const now = Date.now();
  const insEv = (rid: number, actor: number | null, action: string, from: string | null, to: string | null, at: Date, step: number | null, note: string | null = null) =>
    query(`INSERT INTO request_events (request_id, actor_id, action, from_status, to_status, step, round, note, created_at) VALUES ($1,$2,$3,$4,$5,$6,1,$7,$8)`, [rid, actor, action, from, to, step, note, at]);

  for (let i = 0; i < 620; i++) {
    const c = wpick<string>([['HCM', 38], ['HN', 24], ['DN', 15], ['CT', 12], ['HP', 11]]);
    const ukey = pick(Object.keys(KEY_DEPT));
    const dept = KEY_DEPT[ukey];
    const requester = U[c][ukey];
    const mainCat = wpick<number>(DEPT_CATS[dept]);
    const nLines = wpick<number>([[1, 70], [2, 25], [3, 5]]);
    const [lo, hi] = RANGE[mainCat];
    const base = Math.round((lo * Math.pow(hi / lo, rnd())) * 10) / 10 * 1_000_000;
    const lines: { cat: number; amount: number; vat: number }[] = [];
    for (let k = 0; k < nLines; k++) lines.push({ cat: k === 0 ? mainCat : wpick<number>(DEPT_CATS[dept]), amount: Math.round((base / nLines) / 100_000) * 100_000 || 100_000, vat: pick([0, 8, 10, 10]) });
    const total = lines.reduce((s, l) => s + Math.round(l.amount * (1 + l.vat / 100)), 0);
    const submitted = new Date(now - (2 + rnd() * 178) * 24 * HOURS);
    submitted.setUTCHours(1 + Math.floor(rnd() * 9), Math.floor(rnd() * 60), 0, 0);   // giờ hành chính (UTC+7)
    const title = `${pick(TITLE[mainCat])} – ${submitted.toLocaleString('en', { month: 'long', timeZone: 'UTC' })}`;
    const payee = pick(PAYEE);
    const roll = rnd();
    const draft = roll < 0.03;
    const cancelled = !draft && roll < 0.05;
    const code = draft ? null : `${c}-2026-${String(++cnt[c]).padStart(5, '0')}`;

    // mô phỏng tiến trình duyệt
    const chain = [{ type: 'dept_head', who: U[c][HEAD_KEY[dept]] }, { type: 'branch_director', who: U[c][gdKey] }, { type: 'chief_accountant', who: U[c][chiefKey] }];
    const steps: { no: number; type: string; status: string; act: Date | null; at: Date | null; who: number | null }[] = [];
    let t = submitted.getTime();
    let status = draft ? 'draft' : cancelled ? 'cancelled' : 'pending';
    let approvedAt: Date | null = null, paidAt: Date | null = null, stopped = false;
    if (!draft && !cancelled) {
      for (let s = 0; s < chain.length; s++) {
        if (stopped) { steps.push({ no: s + 1, type: chain[s].type, status: 'waiting', act: null, at: null, who: null }); continue; }
        const activated = new Date(t);
        const actTime = t + HRS[chain[s].type]() * HOURS;
        if (actTime > now) { steps.push({ no: s + 1, type: chain[s].type, status: 'pending', act: activated, at: null, who: null }); stopped = true; status = 'pending'; continue; }
        if (rnd() < FAIL[chain[s].type]) {
          const bad = rnd() < 0.6 ? 'returned' : 'rejected';
          steps.push({ no: s + 1, type: chain[s].type, status: bad, act: activated, at: new Date(actTime), who: chain[s].who });
          status = bad; stopped = true; continue;
        }
        steps.push({ no: s + 1, type: chain[s].type, status: 'approved', act: activated, at: new Date(actTime), who: chain[s].who });
        t = actTime;
        if (s === chain.length - 1) {
          approvedAt = new Date(t); status = 'approved';
          const payAt = t + (2 + expo(20) + (rnd() < 0.12 ? expo(70) : 0)) * HOURS;
          if (payAt <= now) { paidAt = new Date(payAt); status = 'paid'; }
        }
      }
    }
    const acc = status === 'paid' || (status === 'approved' && rnd() < 0.5) ? U[c][rnd() < 0.5 ? 'kt1' : 'kt2'] : null;
    const curStep = status === 'pending' ? (steps.find((x) => x.status === 'pending')?.no ?? 0) : 0;
    const r = await query(
      `INSERT INTO payment_requests (code, company_id, template_id, requester_id, department_id, title, payee_name, total_amount, status, current_step, round,
         accountant_id, submitted_at, approved_at, paid_at, paid_by, voucher_no, completed_at, form_data, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,1,$11,$12,$13,$14,$15,$16,$17,$18,$19,$19) RETURNING id`,
      [code, companyIds[c], tplIds[0], requester, deptIds[c][dept], title, payee, total, status, curStep, acc,
        draft ? null : submitted, approvedAt, paidAt, paidAt ? acc : null, paidAt ? `PC-2026-${String(1000 + i)}` : null,
        paidAt ?? (['rejected', 'cancelled'].includes(status) ? submitted : null), JSON.stringify({ invoice_no: `INV-${20000 + i}`, payment_method: 'Bank transfer' }), submitted]);
    const id = r[0].id as number;
    for (let k = 0; k < lines.length; k++) await query('INSERT INTO request_lines (request_id, category_id, description, amount, vat_rate, sort) VALUES ($1,$2,$3,$4,$5,$6)', [id, catIds[lines[k].cat], title, lines[k].amount, lines[k].vat, k]);
    await insEv(id, requester, 'created', null, 'draft', submitted, null);
    if (draft) continue;
    await insEv(id, requester, 'submitted', 'draft', 'pending', submitted, 1);
    for (const s of steps) {
      await query(`INSERT INTO request_steps (request_id, round, step_no, approver_type, status, acted_by, acted_at, activated_at) VALUES ($1,1,$2,$3,$4,$5,$6,$7)`, [id, s.no, s.type, s.status, s.who, s.at, s.act]);
      if (s.at) await insEv(id, s.who, s.status, 'pending', s.status === 'approved' ? (s.no === 3 ? 'approved' : 'pending') : s.status, s.at, s.no, s.status === 'approved' ? null : 'See notes in the request.');
    }
    if (cancelled) await insEv(id, requester, 'cancelled', 'pending', 'cancelled', new Date(submitted.getTime() + 3 * HOURS), null);
    if (paidAt) await insEv(id, acc, 'paid', 'approved', 'paid', paidAt, null, `PC-2026-${String(1000 + i)}`);
  }
  for (const [c, n] of Object.entries(cnt)) if (n) await query(`INSERT INTO code_counters (company_id, year, seq) VALUES ($1, 2026, $2) ON CONFLICT (company_id, year) DO UPDATE SET seq = EXCLUDED.seq`, [companyIds[c], n]);

  // ===== Ngân sách: theo tháng thực tế ± biên độ; một số dòng bật "chặn khi vượt" =====
  const used = await query<any>(
    `SELECT pr.company_id, pr.department_id, l.category_id, date_trunc('month', pr.submitted_at)::date AS m, sum(round(l.amount*(1+l.vat_rate/100))) AS used
       FROM request_lines l JOIN payment_requests pr ON pr.id=l.request_id
      WHERE pr.status IN ('pending','approved','paid') AND pr.submitted_at IS NOT NULL GROUP BY 1,2,3,4`);
  const groups = new Map<string, { co: number; d: number; ca: number; byM: Map<string, number> }>();
  for (const u of used) {
    const k = `${u.company_id}|${u.department_id}|${u.category_id}`;
    if (!groups.has(k)) groups.set(k, { co: u.company_id, d: u.department_id, ca: u.category_id, byM: new Map() });
    groups.get(k)!.byM.set(new Date(u.m).toISOString().slice(0, 7), Number(u.used));
  }
  const months: string[] = [];
  const cur = new Date(); cur.setUTCDate(1);
  for (let k = -6; k <= 2; k++) months.push(new Date(Date.UTC(cur.getUTCFullYear(), cur.getUTCMonth() + k, 1)).toISOString().slice(0, 7));
  let nb = 0;
  for (const g of groups.values()) {
    const vals = [...g.byM.values()];
    const avg = vals.reduce((s, v) => s + v, 0) / Math.max(vals.length, 1);
    const block = rnd() < 0.18;
    for (const ym of months) {
      const baseAmt = g.byM.get(ym) ?? avg;
      const amount = Math.max(2_000_000, Math.round((baseAmt * (0.92 + rnd() * 0.6)) / 1_000_000) * 1_000_000);
      await query(`INSERT INTO budgets (company_id, department_id, category_id, year, month, amount, block_on_exceed) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING`,
        [g.co, g.d, g.ca, Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), amount, block]);
      nb++;
    }
  }
  await query(
    `UPDATE payment_requests pr SET over_budget = TRUE WHERE pr.status IN ('pending','approved','paid') AND EXISTS (
       SELECT 1 FROM request_lines l JOIN budgets b ON b.company_id=pr.company_id AND b.department_id=pr.department_id AND b.category_id=l.category_id
          AND b.year=extract(year FROM pr.submitted_at) AND b.month=extract(month FROM pr.submitted_at)
        WHERE l.request_id=pr.id AND (SELECT sum(round(l2.amount*(1+l2.vat_rate/100))) FROM request_lines l2 JOIN payment_requests p2 ON p2.id=l2.request_id
              WHERE p2.company_id=pr.company_id AND p2.department_id=pr.department_id AND l2.category_id=l.category_id
                AND p2.status IN ('pending','approved','paid') AND date_trunc('month',p2.submitted_at)=date_trunc('month',pr.submitted_at)) > b.amount)`);
  console.log(`Demo data: 620 requests, ${nb} budget lines.`);

  console.log(`Seed done: ${COMPANIES.length} branches, ${(await query('SELECT count(*)::int AS n FROM users'))[0].n} users, ${seq + 1} sample requests.`);
  console.log(`Demo accounts: admin@mega.vn, ceo@mega.vn, fd@mega.vn, nv.kd1.hcm@mega.vn ...  Password: ${DEMO_PASSWORD}  PIN: ${DEMO_PIN}`);
  await pool.end();
}
main().catch((e) => { console.error(e); process.exit(1); });
