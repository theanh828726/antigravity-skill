// Quick approve from email, overdue reminders + escalation, trial email redirect, Dong A form and slip PDF.
// Needs: API running + fresh demo seed (npm run seed -- --reset). For the redirect check start the API with MAIL_REDIRECT_TO set.
import pg from 'pg';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const B = process.env.API_URL ?? 'http://localhost:4000';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? 'postgres://mega:mega_dev@localhost:5432/mega_payment' });
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '  ✓' : '  ✗ FAIL'} ${m}`); };

async function login(email, lang = 'en') {
  const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Mega@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const call = async (method, url, body, auth = true) => {
    const res = await fetch(B + url, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { Cookie: cookie } : {}), 'X-Lang': lang }, body: body ? JSON.stringify(body) : undefined });
    const t = await res.text();
    return { status: res.status, data: t ? JSON.parse(t) : null };
  };
  return { call, cookie, me: await r.json() };
}
const anon = async (method, url, body, lang = 'en') => {
  const res = await fetch(B + url, { method, headers: { 'Content-Type': 'application/json', 'X-Lang': lang }, body: body ? JSON.stringify(body) : undefined });
  const t = await res.text();
  return { status: res.status, data: t ? JSON.parse(t) : null };
};
const PIN = '123456';
const admin = await login('admin@mega.vn');
const staff = await login('nv.kd1.mega@mega.vn');
const tp = await login('tp.kd.mega@mega.vn');
const gd = await login('gd.mega@mega.vn');
const kdDept = staff.me.department.id;

async function newRequest(title, amount = 2_579_400) {
  const c = await staff.call('POST', '/api/requests', { companyId: 1, templateId: 1, departmentId: kdDept, title, payeeName: 'Test Supplier',
    formData: { reason: 'Customer entertainment', cost_code: 'CP-001', commitment: true }, lines: [{ categoryId: 3, description: 'Dinner with customer', amount, vatRate: 0 }] });
  const s = await staff.call('POST', `/api/requests/${c.data.id}/submit`, {});
  return { id: c.data.id, submit: s };
}
const mailsFor = async (requestId, template) => (await pool.query(`SELECT * FROM email_logs WHERE request_id=$1 AND template_code=$2 ORDER BY id`, [requestId, template])).rows;
const tokenOf = (body) => /\/q\/([A-Za-z0-9_-]+)/.exec(body)?.[1];

console.log('1. Dong A form');
const meta = (await staff.call('GET', '/api/meta?companyId=1')).data;
ok(meta.templates.length === 1 && meta.templates[0].code === 'GDNTT', 'The Dong A "Giấy đề nghị thanh toán" is the only form');
const fields = meta.templates[0].fields;
ok(fields.map((f) => f.key).join() === 'reason,cost_code,commitment' && fields[0].label_vi === 'Lý do thanh toán' && fields[1].label_vi === 'Mã chi phí', 'Fields: Reason (Lý do thanh toán), Cost code (Mã chi phí), commitment');
let r = await staff.call('POST', '/api/requests', { companyId: 1, templateId: 1, departmentId: kdDept, title: 'No commitment', payeeName: 'X', formData: { reason: 'r' }, lines: [{ categoryId: 3, description: 'd', amount: 1000, vatRate: 0 }] });
r = await staff.call('POST', `/api/requests/${r.data.id}/submit`, {});
ok(r.status === 400 && /Please enter: I certify/.test(r.data.error), 'The commitment checkbox is required: ' + r.data.error.slice(0, 60) + '…');
const cs = (await admin.call('GET', '/api/admin/companies')).data.map((c) => c.name_vi);
ok(['Công ty Mega', 'Công ty Đông Á', 'Công ty Maxxcare'].every((n) => cs.includes(n)), 'Companies: ' + cs.join(', '));

console.log('2. Email goes to approvers with a quick link (and trial redirect)');
const A = await newRequest('Quick approve test A');
ok(A.submit.status === 200, `Request ${A.submit.data?.code} submitted`);
let mails = await mailsFor(A.id, 'approval_request');
ok(mails.length >= 1, `Approval email queued for ${mails.length} approver(s)`);
const settings = (await admin.call('GET', '/api/admin/settings')).data;
if (settings.mailRedirectTo) {
  ok(mails.every((m) => m.to_email === settings.mailRedirectTo && m.subject.startsWith('[TRIAL → ')), `Trial mode: delivered to ${settings.mailRedirectTo}, subject shows the intended recipient`);
} else console.log('  - (MAIL_REDIRECT_TO not set: redirect check skipped)');
const mail = mails.find((m) => /tp\.kd\.mega@mega\.vn/.test(m.subject + m.body));
ok(!!mail && tokenOf(mail.body), 'Department head email contains a one-time /q/ link');
const tok = tokenOf(mail.body);
ok(/Quick action with your PIN/.test(mail.body) || /Xử lý nhanh bằng mã PIN/.test(mail.body), 'Link is explained in the email text');

console.log('3. Quick page');
r = await anon('GET', `/api/quick/${tok}`);
ok(r.status === 200 && r.data.request.code === A.submit.data.code && r.data.request.approver_type === 'dept_head', 'Link resolves to the request and the exact step');
ok(!('lines' in r.data.request) && !('attachments' in r.data.request), 'Only a summary is exposed (no lines or attachments)');
r = await anon('GET', '/api/quick/' + 'A'.repeat(43));
ok(r.status === 404 && r.data.reason === 'invalid', 'Unknown token rejected');
r = await anon('GET', '/api/quick/short');
ok(r.status === 404, 'Malformed token rejected');
r = await anon('POST', `/api/quick/${tok}/act`, { action: 'approve', pin: '000000' });
ok(r.status === 403 && /Incorrect PIN/.test(r.data.error), 'Wrong PIN refused: ' + r.data.error);
r = await anon('POST', `/api/quick/${tok}/act`, { action: 'approve', pin: '111111' }, 'vi');
ok(/PIN không đúng/.test(r.data.error), 'Error is translated (VI)');
r = await anon('POST', `/api/quick/${tok}/act`, { action: 'reject', pin: PIN });
ok(r.status === 400 && /note is required/.test(r.data.error), 'Reject needs a note');
r = await anon('POST', `/api/quick/${tok}/act`, { action: 'approve', pin: PIN });
ok(r.status === 200 && r.data.result === 'next', 'Approved from the email link with the PIN');
const detA = (await tp.call('GET', `/api/requests/${A.id}`)).data;
ok(detA.steps.find((s) => s.approver_type === 'dept_head').status === 'approved' && detA.steps.find((s) => s.approver_type === 'branch_director').status === 'pending', 'Request moved on to the branch director');
ok(detA.events.some((e) => e.action === 'approved' && e.step === 1), 'The decision is in the processing history');
r = await anon('GET', `/api/quick/${tok}`);
ok(r.status === 404 && r.data.reason === 'used', 'The link cannot be reused (reason: used)');
r = await anon('POST', `/api/quick/${tok}/act`, { action: 'approve', pin: PIN });
ok(r.status === 404, 'Replaying the link is refused');
const nextMail = (await mailsFor(A.id, 'approval_request')).find((m) => m.id > mail.id && tokenOf(m.body));
ok(!!nextMail, 'The next approver (branch director) receives their own quick link');
const audit = (await pool.query(`SELECT count(*)::int n FROM audit_logs WHERE action='quick_approve' AND entity_id=$1`, [String(A.id)])).rows[0].n;
ok(audit === 1, 'The decision is written to the audit log');

console.log('4. Link dies when decided another way / expires');
const Bq = await newRequest('Quick approve test B');
const tokB = tokenOf((await mailsFor(Bq.id, 'approval_request')).find((m) => /tp\.kd\.mega@mega\.vn/.test(m.subject + m.body)).body);
r = await tp.call('POST', '/api/approvals/act', { ids: [Bq.id], action: 'approve', pin: PIN });
ok(r.data.okCount === 1, 'Approved through the normal screen');
r = await anon('GET', `/api/quick/${tokB}`);
ok(r.status === 404 && ['used', 'closed'].includes(r.data.reason), 'The email link is dead after the step was decided elsewhere (' + r.data.reason + ')');
const C = await newRequest('Quick approve test C');
const tokC = tokenOf((await mailsFor(C.id, 'approval_request')).find((m) => /tp\.kd\.mega@mega\.vn/.test(m.subject + m.body)).body);
await pool.query(`UPDATE quick_tokens SET expires_at = now() - interval '1 minute' WHERE request_id=$1`, [C.id]);
r = await anon('GET', `/api/quick/${tokC}`);
ok(r.status === 404 && r.data.reason === 'expired', 'Expired link refused');
const D = await newRequest('Quick approve test D');
const tokD = tokenOf((await mailsFor(D.id, 'approval_request')).find((m) => /tp\.kd\.mega@mega\.vn/.test(m.subject + m.body)).body);
r = await anon('POST', `/api/quick/${tokD}/act`, { action: 'return', pin: PIN, note: 'Please add the invoice number' });
ok(r.status === 200 && r.data.result === 'returned', 'Return with a note works from the link');
ok((await staff.call('GET', `/api/requests/${D.id}`)).data.status === 'returned', 'Requester sees the request as returned');

console.log('5. Overdue reminders and escalation');
let s = (await admin.call('GET', '/api/admin/settings')).data;
ok(s.sla.enabled && s.sla.approvalHours === 24 && s.sla.escalateHours === 72 && s.quick.enabled, 'Defaults: remind after 24 h, escalate after 72 h, quick approve on');
r = await admin.call('PUT', '/api/admin/settings', { sla: { ...s.sla, sendFrom: 18, sendTo: 8 }, quick: s.quick });
ok(r.status === 400, 'Invalid sending window rejected');
r = await staff.call('GET', '/api/admin/settings');
ok(r.status === 403, 'Non-admin cannot read settings');
const E = await newRequest('Overdue test E');
await pool.query(`UPDATE request_steps SET activated_at = now() - interval '30 hours' WHERE request_id=$1 AND status='pending'`, [E.id]);
r = await admin.call('POST', '/api/admin/sla/run', {});
ok(r.status === 200 && r.data.reminders >= 1, `Run now: ${r.data.reminders} reminder(s), ${r.data.escalations} escalation(s), ${r.data.accounting} accounting`);
let rem = await mailsFor(E.id, 'sla_reminder');
ok(rem.length >= 1 && /waiting 30h|chờ 30h/.test(rem[0].subject), 'Reminder sent to the approver: "' + rem[0]?.subject.replace(/^\[TRIAL → [^\]]+\] /, '') + '"');
ok(rem.some((m) => tokenOf(m.body)), 'The reminder carries a fresh quick link');
ok((await mailsFor(E.id, 'sla_escalation')).length === 0, 'No escalation yet at 30 h');
const count1 = (await pool.query(`SELECT reminder_count FROM request_steps WHERE request_id=$1 AND status='pending'`, [E.id])).rows[0].reminder_count;
await admin.call('POST', '/api/admin/sla/run', {});
const count2 = (await pool.query(`SELECT reminder_count FROM request_steps WHERE request_id=$1 AND status='pending'`, [E.id])).rows[0].reminder_count;
ok(count1 === 1 && count2 === 1, 'Not repeated within the repeat window (no spam)');
await pool.query(`UPDATE request_steps SET activated_at = now() - interval '80 hours', last_reminded_at = now() - interval '30 hours' WHERE request_id=$1 AND status='pending'`, [E.id]);
r = await admin.call('POST', '/api/admin/sla/run', {});
const esc = await mailsFor(E.id, 'sla_escalation');
ok(esc.length >= 1 && /Escalation|Báo cáo chậm/.test(esc[0].subject), 'At 80 h the branch director is told (escalation)');
ok(esc.every((m) => !/tp\.kd\.mega@mega\.vn/.test(m.subject + m.body)), 'Escalation does not go to the person who is already responsible');
const acc = (await pool.query(`SELECT id FROM payment_requests WHERE company_id=1 AND status='approved' ORDER BY id LIMIT 1`)).rows[0];
await pool.query(`UPDATE payment_requests SET approved_at = now() - interval '60 hours', acc_reminded_at = NULL WHERE id=$1`, [acc.id]);
r = await admin.call('POST', '/api/admin/sla/run', {});
ok(r.data.accounting >= 1 && (await mailsFor(acc.id, 'accounting_reminder')).length >= 1, 'Approved-but-unpaid request: accounting is reminded');
r = await admin.call('PUT', '/api/admin/settings', { sla: { ...s.sla, enabled: false }, quick: { ...s.quick, enabled: false } });
const F = await newRequest('Quick disabled test F');
ok((await mailsFor(F.id, 'approval_request')).every((m) => !tokenOf(m.body)), 'With quick approve switched off, emails carry no quick link');
await admin.call('PUT', '/api/admin/settings', { sla: s.sla, quick: s.quick });

console.log('6. Payment slip PDF (Dong A layout)');
const paidId = (await pool.query(`SELECT id FROM payment_requests WHERE status='paid' AND company_id=1 AND total_amount=21500000 LIMIT 1`)).rows[0].id;
const pdfRes = await fetch(`${B}/api/requests/${paidId}/pdf?lang=vi`, { headers: { Cookie: admin.cookie } });
const pdf = Buffer.from(await pdfRes.arrayBuffer());
const f = path.join(os.tmpdir(), 'slip-test.pdf'); fs.writeFileSync(f, pdf);
ok(pdfRes.status === 200 && pdf.subarray(0, 4).toString() === '%PDF', 'PDF generated');
const txt = spawnSync('pdftotext', ['-layout', f, '-']);
if (txt.status === 0) {
  const t = txt.stdout.toString();
  ok(/GIẤY ĐỀ NGHỊ THANH TOÁN/.test(t) && /Kính gửi:\s*Ban Giám đốc chi nhánh/.test(t), 'Title and "Kính gửi: Ban Giám đốc chi nhánh"');
  ok(/Hai mươi mốt triệu năm trăm nghìn đồng/.test(t), 'Amount in words is correct (21,500,000)');
  ok(/BẢNG KÊ THANH TOÁN/.test(t) && /GIÁM ĐỐC/.test(t) && /KẾ TOÁN TRƯỞNG/.test(t) && /TRƯỞNG BỘ PHẬN/.test(t) && /NGƯỜI TRÌNH/.test(t), 'Schedule table and the four signature blocks');
  ok(/Mã chi phí/.test(t) && /Lý do thanh toán/.test(t), 'Reason and cost code printed');
} else console.log('  - (pdftotext not installed: text checks skipped)');
const en = await fetch(`${B}/api/requests/${paidId}/pdf?lang=en`, { headers: { Cookie: admin.cookie } });
fs.writeFileSync(f, Buffer.from(await en.arrayBuffer()));
const t2 = spawnSync('pdftotext', ['-layout', f, '-']);
if (t2.status === 0) ok(/PAYMENT REQUEST/.test(t2.stdout.toString()) && /Twenty-one million five hundred thousand dong/.test(t2.stdout.toString()), 'English version: title and amount in words');

await pool.end();
console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
