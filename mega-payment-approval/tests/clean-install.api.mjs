// Fresh production install: bootstrap admin -> CSV import (300 users) -> first login -> clean chain. Needs: migrate + bootstrap on an EMPTY database, API running.
//   ADMIN_EMAIL=it@mega-test.vn node tests/clean-install.api.mjs '<admin password>'
const B = process.env.API_URL ?? 'http://localhost:4100';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '  ✓' : '  ✗ FAIL'} ${m}`); };
const login = async (email, password) => {
  const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  if (r.status !== 200) return { status: r.status };
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = async (m, u, b) => { const x = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: B }, body: b ? JSON.stringify(b) : undefined }); const t = await x.text(); return { status: x.status, data: t ? JSON.parse(t) : null }; };
  return { status: 200, call, me: await r.json() };
};
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'it@mega-test.vn';
const admin = await login(ADMIN_EMAIL, process.argv[2] ?? process.env.ADMIN_PASSWORD);
ok(admin.status === 200, 'Bootstrap admin signs in');
let r = await admin.call('POST', '/api/admin/departments', { company_id: 1, code: 'KD', name: 'Sales', name_vi: 'Kinh doanh' });
ok(r.status === 200, 'Department created');
r = await admin.call('POST', '/api/admin/departments', { company_id: 1, code: 'KT', name: 'Accounting', name_vi: 'Kế toán' });

console.log('1. Import dry run with deliberate errors');
const good = Array.from({ length: 300 }, (_, i) => ({ email: `user${i}@mega-test.vn`, fullName: `Người dùng ${i}`, positionCode: i % 10 === 0 ? 'TP' : 'NV', companyCode: 'MEGA', departmentCode: 'KD', roles: i % 10 === 0 ? 'approver' : 'requester', lang: i % 2 ? 'vi' : 'en' }));
const bad = [
  { email: 'not-an-email', fullName: 'X' }, { email: 'user1@mega-test.vn', fullName: 'Dup in file' }, { email: ADMIN_EMAIL, fullName: 'Existing' },
  { email: 'a1@mega-test.vn', fullName: '', positionCode: 'ZZ' }, { email: 'a2@mega-test.vn', fullName: 'Bad co', companyCode: 'NOPE' }, { email: 'a3@mega-test.vn', fullName: 'Bad dept', companyCode: 'MEGA', departmentCode: 'XX' },
  { email: 'a4@mega-test.vn', fullName: 'Bad role', companyCode: 'MEGA', roles: 'superuser' }, { email: 'a5@mega-test.vn', fullName: 'Roles no company', roles: 'ceo' }, { email: 'a6@mega-test.vn', fullName: 'Short pw', password: '123' },
];
const rows = [...good, ...bad];
let t0 = Date.now();
r = await admin.call('POST', '/api/admin/users/import', { dryRun: true, rows });
ok(r.status === 200 && r.data.total === 309 && r.data.valid === 300, `Dry run: ${r.data.valid} valid / ${r.data.total - r.data.valid} with errors (${Date.now() - t0} ms)`);
const codes = new Set(r.data.rows.filter((x) => !x.ok).flatMap((x) => x.errors.map((e) => e.code)));
ok(['email_invalid', 'email_duplicate', 'email_exists', 'name_missing', 'position_unknown', 'company_unknown', 'department_unknown', 'role_unknown', 'roles_need_company', 'password_short'].every((c) => codes.has(c)), 'All error kinds detected: ' + [...codes].join(', '));
const cnt0 = (await admin.call('GET', '/api/admin/users')).data.length;
ok(cnt0 === 1, 'Dry run created nothing');

console.log('2. Real import');
t0 = Date.now();
r = await admin.call('POST', '/api/admin/users/import', { dryRun: false, rows });
ok(r.status === 200 && r.data.created.length === 300 && r.data.skipped.length === 9, `Created ${r.data.created.length}, skipped ${r.data.skipped.length} (${Date.now() - t0} ms)`);
const cred = r.data.created.find((c) => c.email === 'user1@mega-test.vn');
ok(cred.password.length >= 12, 'Temporary password generated (' + cred.password.length + ' chars)');
const all = (await admin.call('GET', '/api/admin/users')).data;
ok(all.length === 301, 'Users in DB: ' + all.length);
r = await admin.call('POST', '/api/admin/users/import', { dryRun: false, rows: good.slice(0, 3) });
ok(r.data.created.length === 0, 'Re-importing the same emails creates nothing (idempotent)');

console.log('3. Imported user signs in');
const u = await login(cred.email, cred.password);
ok(u.status === 200 && u.me.mustChangePw === true, 'First login works and must change password');
ok(u.me.companies[0].roles.includes('requester') && u.me.position.name === 'Staff' && u.me.lang === 'vi', 'Roles, job title and language applied: ' + JSON.stringify({ r: u.me.companies[0].roles, p: u.me.position.name, l: u.me.lang }));
r = await u.call('POST', '/api/me/password', { current: cred.password, next: 'Brand-new-pass-1' });
ok(r.status === 200, 'Password changed');
const u2 = await login(cred.email, 'Brand-new-pass-1');
ok(u2.status === 200 && u2.me.mustChangePw === false, 'mustChangePw cleared after changing password');
r = await u2.call('GET', '/api/admin/users');
ok(r.status === 403, 'Imported non-admin cannot reach admin endpoints');
const adminEn = await u2.call('POST', '/api/admin/users/import', { rows: good.slice(0, 1) });
ok(adminEn.status === 403, 'Non-admin cannot import users');

console.log('4. Chain works on clean install (bootstrap data)');
const requester = await login(cred.email, 'Brand-new-pass-1');
r = await requester.call('GET', '/api/meta?companyId=1');
ok(r.data.templates.length === 1 && r.data.templates[0].code === 'GDNTT' && r.data.categories.length === 10, 'Bootstrap: the Dong A form and 10 categories present');
const ch = (await admin.call('GET', '/api/admin/chains')).data.positions.find((p) => p.code === 'NV');
ok(ch.steps.join() === 'dept_head,branch_director,chief_accountant', 'Approval chain for Staff seeded');
r = await requester.call('POST', '/api/requests', { companyId: 1, templateId: 1, departmentId: 1, title: 'Smoke', payeeName: 'X', formData: { reason: 'r', commitment: true }, lines: [{ categoryId: 1, description: 'd', amount: 1000, vatRate: 0 }] });
r = await requester.call('POST', `/api/requests/${r.data.id}/submit`, {});
ok(r.status === 400 && /No approver found for step/.test(r.data.error), 'Submit explains the missing approver when roles are not configured yet: ' + r.data.error);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
