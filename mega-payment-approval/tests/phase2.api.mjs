// Phase 2: approval workflow, PIN, batch actions, delegation, accounting, email, bilingual errors. Needs: API running + fresh demo seed.
const B = process.env.API_URL ?? 'http://localhost:4000';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log(`${c ? '  ✓' : '  ✗ FAIL'} ${m}`); };
async function login(email, lang = 'en') {
  const r = await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'Mega@2026' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const me = await r.json();
  const call = async (method, url, body) => {
    const res = await fetch(B + url, { method, headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Lang': lang }, body: body ? JSON.stringify(body) : undefined });
    const t = await res.text();
    return { status: res.status, data: t ? JSON.parse(t) : null };
  };
  return { me, call, cookie };
}
const CID = 1, PIN = '123456';
const T = { conf: 'Customer conference trip to Can Tho – advance', fb: 'Facebook advertising – October', ac: 'Office air-conditioner repair', trade: 'Trade-show booth design', lic: 'Software licences – annual renewal' };
const ceo = await login('ceo@mega.vn');
const idOf = async (title) => (await ceo.call('GET', `/api/requests?companyId=${CID}&scope=company&limit=200&q=${encodeURIComponent(title)}`)).data.items.find((x) => x.title === title && x.code?.startsWith('HCM')).id;
const inboxOf = async (u) => (await u.call('GET', `/api/approvals/inbox?companyId=${CID}`)).data.items;
const ID = Object.fromEntries(await Promise.all(Object.entries(T).map(async ([k, v]) => [k, await idOf(v)])));

console.log('1. Approval chain by job title');
const tpkd = await login('tp.kd.hcm@mega.vn');
let box = await inboxOf(tpkd);
ok(box.find((i) => i.id === ID.conf)?.approver_type === 'dept_head', 'Sales head sees the conference advance at step "dept_head"');
ok(!box.some((i) => i.id === ID.fb), 'Requests at other steps are not in the Sales head inbox');
const staff = await login('nv.kd1.hcm@mega.vn');
ok((await inboxOf(staff)).length === 0, 'A plain staff member has an empty inbox');

console.log('2. PIN gate + validation (EN/VI)');
let r = await tpkd.call('POST', '/api/approvals/act', { ids: [ID.conf], action: 'approve', pin: '000000' });
ok(r.status === 403 && /Incorrect PIN \(4 attempts left\)/.test(r.data.error), 'Wrong PIN (EN): ' + r.data.error);
const tpkdVi = await login('tp.kd.hcm@mega.vn', 'vi');
r = await tpkdVi.call('POST', '/api/approvals/act', { ids: [ID.conf], action: 'approve', pin: '111111' });
ok(r.status === 403 && /PIN không đúng \(còn 3 lần thử\)/.test(r.data.error), 'Wrong PIN (VI): ' + r.data.error);
r = await tpkd.call('POST', '/api/approvals/act', { ids: [ID.conf], action: 'reject', pin: PIN });
ok(r.status === 400 && /note is required/.test(r.data.error), 'Reject without a note blocked (EN)');
r = await tpkdVi.call('POST', '/api/approvals/act', { ids: [ID.conf], action: 'return', pin: PIN });
ok(r.status === 400 && /Cần nhập ghi chú/.test(r.data.error), 'Same error in Vietnamese');

console.log('3. Approve moves the request to the next level');
r = await tpkd.call('POST', '/api/approvals/act', { ids: [ID.conf], action: 'approve', pin: PIN, note: 'OK' });
ok(r.status === 200 && r.data.okCount === 1, 'Sales head approved with the right PIN');
ok(!(await inboxOf(tpkd)).some((i) => i.id === ID.conf), 'Request left the Sales head inbox');
r = await tpkd.call('POST', '/api/approvals/act', { ids: [ID.conf], action: 'approve', pin: PIN });
ok(r.data.results[0].ok === false, 'Same step cannot be approved twice: ' + r.data.results[0].error);

console.log('4. Branch director batch approve');
const gd = await login('gd.hcm@mega.vn');
box = await inboxOf(gd);
ok([ID.conf, ID.fb].every((id) => box.some((i) => i.id === id)), 'Branch director sees both requests');
ok(box.find((i) => i.id === ID.fb).step_index === 2 && box.find((i) => i.id === ID.fb).step_total === 3, 'Step progress is reported (2 / 3)');
r = await gd.call('POST', '/api/approvals/act', { ids: [ID.conf, ID.fb], action: 'approve', pin: PIN });
ok(r.data.okCount === 2, 'Batch of 2 approved with ONE PIN');

console.log('5. Delegation');
const ktt = await login('ktt.hcm@mega.vn'), kt1 = await login('kt1.hcm@mega.vn');
const today = new Date().toISOString().slice(0, 10);
const kt1Id = (await ktt.call('GET', '/api/delegations/candidates')).data.find((u) => u.email === 'kt1.hcm@mega.vn').id;
r = await ktt.call('POST', '/api/delegations', { delegateId: kt1Id, fromDate: today, toDate: today });
ok(r.status === 200, 'Chief accountant delegates to Accountant 1 for today');
r = await ktt.call('POST', '/api/delegations', { delegateId: kt1Id, fromDate: today, toDate: '2000-01-01' });
ok(r.status === 400, 'Invalid date range rejected');
const kttBox = await inboxOf(ktt), kt1Box = await inboxOf(kt1);
ok([ID.ac, ID.fb, ID.conf].every((id) => kttBox.some((i) => i.id === id)), 'Chief accountant inbox has the 3 requests');
ok(kt1Box.find((i) => i.id === ID.fb)?.on_behalf_of === ktt.me.id, 'Delegate sees them "on behalf of" the chief accountant');
r = await kt1.call('POST', '/api/approvals/act', { ids: [ID.fb], action: 'approve', pin: PIN, note: 'By delegate' });
ok(r.data.okCount === 1, 'Delegate approved one request');
const fb = (await ktt.call('GET', `/api/requests/${ID.fb}`)).data;
ok(fb.status === 'approved' && fb.steps.find((s) => s.approver_type === 'chief_accountant').on_behalf_name, 'Request approved; step records who acted on behalf of whom');
r = await ktt.call('POST', '/api/approvals/act', { ids: [ID.ac, ID.conf], action: 'approve', pin: PIN });
ok(r.data.okCount === 2, 'Chief accountant approved the rest');

console.log('6. Accounting');
const acc = (await kt1.call('GET', `/api/accounting?companyId=${CID}&tab=approved`)).data;
ok([ID.fb, ID.ac, ID.conf, ID.lic].every((id) => acc.items.some((i) => i.id === id)), `Accounting queue has all approved requests (${acc.items.length})`);
r = await kt1.call('POST', `/api/accounting/${ID.lic}/claim`, {});
ok(r.status === 200, 'Accountant claims an unassigned request');
r = await kt1.call('POST', `/api/accounting/${ID.lic}/claim`, {});
ok(r.status === 409, 'Cannot claim twice');
r = await kt1.call('POST', `/api/accounting/${ID.conf}/assign`, { accountantId: kt1Id });
ok(r.status === 403, 'A regular accountant cannot assign');
const kt2Id = (await ktt.call('GET', '/api/delegations/candidates')).data.find((u) => u.email === 'kt2.hcm@mega.vn').id;
r = await ktt.call('POST', `/api/accounting/${ID.conf}/assign`, { accountantId: kt2Id });
ok(r.status === 200, 'Chief accountant assigns to Accountant 2');
r = await kt1.call('POST', `/api/accounting/${ID.lic}/pay`, { voucherNo: '' });
ok(r.status === 400, 'Pay requires a voucher number');
r = await kt1.call('POST', `/api/accounting/${ID.conf}/pay`, { voucherNo: 'PC-1' });
ok(r.status === 403, 'Accountant cannot pay a request assigned to someone else');
r = await kt1.call('POST', `/api/accounting/${ID.lic}/pay`, { voucherNo: 'PC-2026-TEST', note: 'bank transfer' });
ok(r.status === 200, 'Accountant records the payment');
const paid = (await staff.call('GET', `/api/requests/${(await ceo.call('GET', `/api/requests?companyId=${CID}&scope=company&q=${encodeURIComponent(T.lic)}`)).data.items[0].id}`)).data;
ok(paid.status === 'paid' && paid.voucher_no === 'PC-2026-TEST', 'Request shows status "paid" with the voucher number');

console.log('7. Returned request: edit and resubmit restarts the chain');
const mkt = await login('nv.mkt.hcm@mega.vn');
r = await mkt.call('POST', `/api/requests/${ID.trade}/submit`, { note: 'x' });
ok(r.status === 400 && /attached document/.test(r.data.error), 'The form requires an attachment: ' + r.data.error);
const fd = new FormData(); fd.append('file', new Blob(['%PDF-1.4 quote']), 'quote.pdf');
const up = await fetch(`${B}/api/requests/${ID.trade}/attachments`, { method: 'POST', headers: { Cookie: mkt.cookie }, body: fd });
ok(up.status === 200, 'Attachment uploaded');
r = await mkt.call('POST', `/api/requests/${ID.trade}/submit`, { note: 'Quotation attached' });
ok(r.status === 200 && r.data.round === 2 && r.data.steps.find((s) => s.status === 'pending')?.step_no === 1, `Resubmitted as round ${r.data.round}; chain restarted at step 1`);
const tpmkt = await login('tp.mkt.hcm@mega.vn');
ok((await inboxOf(tpmkt)).some((i) => i.id === ID.trade), 'Marketing head received the resubmitted request');
r = await tpmkt.call('GET', `/api/requests/${ID.trade}`);
ok(r.status === 200 && r.data.canAct, 'Approver can open the detail and canAct=true');
r = await (await login('nv.kd2.hcm@mega.vn')).call('GET', `/api/requests/${ID.trade}`);
ok(r.status === 403, 'Unrelated staff cannot open someone else’s request');

console.log('8. Admin: chains, emails');
const admin = await login('admin@mega.vn');
const chains = (await admin.call('GET', '/api/admin/chains')).data;
const nv = chains.positions.find((p) => p.code === 'NV');
ok(nv.steps.join() === 'dept_head,branch_director,chief_accountant', 'Chain for Staff: ' + nv.steps.join(' → '));
r = await admin.call('PUT', `/api/admin/chains/${nv.id}`, { steps: ['dept_head', 'branch_director', 'chief_accountant', 'ceo'] });
ok(r.status === 400, 'More than 3 steps rejected');
ok((await admin.call('GET', '/api/admin/email-templates')).data.items.length === 7, '7 email templates');
r = await admin.call('POST', '/api/admin/email-templates/approval_request/test', {});
ok(r.status === 200, 'Test email queued (SMTP configured: ' + r.data.smtpConfigured + ')');
const logs = (await admin.call('GET', '/api/admin/email-logs')).data.items;
ok(logs.some((l) => l.lang === 'vi' && /Kính gửi/.test(l.body)) && logs.some((l) => l.lang === 'en' && /Dear/.test(l.body)), 'Emails are rendered in each recipient’s language');
ok((await staff.call('GET', '/api/admin/chains')).status === 403, 'Non-admin cannot read chains');
r = await admin.call('GET', '/api/admin/users');
ok(r.status === 200 && r.data.length > 60, `Admin users list works (${r.data.length} users)`);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
