import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import PDFDocument from 'pdfkit';
import { requireAuth } from './auth.js';
import { canViewReq, loadFull } from './requests.js';
import { HttpError, TYPE_LABEL } from './workflow.js';
import { langOf } from './i18n.js';
import { TZ } from './tz.js';
import { drawSlip } from './slip.js';

const FONTS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'fonts');
const TEAL = '#0b7f8f';
const NAVY = '#1a2f66';
const INK = '#0f1f2e';
const MUTED = '#64748b';

const T = {
  en: {
    title: 'PAYMENT REQUEST', code: 'Request no.', status: 'Status', company: 'Company', dept: 'Department', requester: 'Requester', submitted: 'Submitted', payee: 'Payee', bank: 'Bank', account: 'Account no.',
    category: 'Category', description: 'Description', exVat: 'Excl. VAT', vat: 'VAT', total: 'Total', grand: 'TOTAL PAYMENT', approvals: 'Approval trail', step: 'Step', approver: 'Approver', decision: 'Decision', time: 'Time', note: 'Note',
    paid: 'Paid', voucher: 'Voucher no.', paidBy: 'Paid by', signRequester: 'Requester', signAccountant: 'Accountant', signApprover: 'Approver', printed: 'Printed', accountant: 'Accountant', onBehalf: 'on behalf of',
    st: { draft: 'Draft', pending: 'Pending approval', returned: 'Returned', rejected: 'Rejected', approved: 'Approved', paid: 'Paid', cancelled: 'Cancelled' } as Record<string, string>,
    dec: { approved: 'Approved', returned: 'Returned', rejected: 'Rejected', pending: 'Pending', waiting: 'Not started' } as Record<string, string>,
  },
  vi: {
    title: 'ĐỀ NGHỊ THANH TOÁN', code: 'Số phiếu', status: 'Trạng thái', company: 'Công ty', dept: 'Phòng ban', requester: 'Người đề nghị', submitted: 'Ngày gửi', payee: 'Đơn vị thụ hưởng', bank: 'Ngân hàng', account: 'Số tài khoản',
    category: 'Hạng mục', description: 'Diễn giải', exVat: 'Chưa VAT', vat: 'VAT', total: 'Thành tiền', grand: 'TỔNG THANH TOÁN', approvals: 'Quá trình duyệt', step: 'Bước', approver: 'Người duyệt', decision: 'Quyết định', time: 'Thời gian', note: 'Ghi chú',
    paid: 'Đã chi', voucher: 'Số chứng từ', paidBy: 'Người chi', signRequester: 'Người đề nghị', signAccountant: 'Kế toán', signApprover: 'Người duyệt', printed: 'In lúc', accountant: 'Kế toán', onBehalf: 'duyệt thay',
    st: { draft: 'Nháp', pending: 'Chờ duyệt', returned: 'Trả lại', rejected: 'Từ chối', approved: 'Đã duyệt', paid: 'Đã chi', cancelled: 'Đã huỷ' } as Record<string, string>,
    dec: { approved: 'Đã duyệt', returned: 'Trả lại', rejected: 'Từ chối', pending: 'Đang chờ', waiting: 'Chưa bắt đầu' } as Record<string, string>,
  },
};

const money = (n: number, lang: string) => `${new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(Math.round(n))} ₫`;
const dt = (s: any, lang: string) => (s ? new Date(s).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: TZ }) : '—');
const clean = (n?: string | null) => (n ?? '').replace(/\s*\(.*\)/, '');

export async function voucherRoutes(app: FastifyInstance) {
  app.get('/api/requests/:id/pdf', { preHandler: requireAuth }, async (req, reply) => {
    const id = Number((req.params as any).id);
    const r = await loadFull(id, req.me);
    if (!r) throw new HttpError(404, 'Request not found');
    if (!(await canViewReq(req.me!, r))) throw new HttpError(403, 'You do not have permission to view this request');
    const lang = langOf((req.query as any).lang ?? req.headers['x-lang']);
    const t = T[lang];
    const loc = (en: string, vi: string | null) => (lang === 'vi' && vi ? vi : en);

    const doc = new PDFDocument({ size: 'A4', margin: 42, info: { Title: `${t.title} ${r.code ?? ''}`, Author: 'MEGA Payment' } });
    doc.registerFont('r', path.join(FONTS, 'DejaVuSans.ttf'));
    doc.registerFont('b', path.join(FONTS, 'DejaVuSans-Bold.ttf'));
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    const done = new Promise<Buffer>((res) => doc.on('end', () => res(Buffer.concat(chunks))));

    // Dong A form: print the official "Giấy đề nghị thanh toán" layout
    if (r.template_code === 'GDNTT') {
      drawSlip(doc, r, lang);
      doc.end();
      const slip = await done;
      return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `inline; filename="${(r.code ?? 'request').replace(/[^\w.-]/g, '_')}.pdf"`).send(slip);
    }

    const W = doc.page.width - 84;
    const X = 42;

    // Header band
    doc.rect(0, 0, doc.page.width, 78).fill(TEAL);
    doc.rect(doc.page.width * 0.62, 0, doc.page.width * 0.38, 78).fill(NAVY).opacity(1);
    doc.fillColor('#fff').font('b').fontSize(20).text('MEGA', X, 24, { continued: true }).font('r').fontSize(14).text('  We care');
    doc.font('b').fontSize(13).fillColor('#fff').text(t.title, X, 30, { width: W, align: 'right' });
    doc.font('r').fontSize(9).text(`${t.code}: ${r.code ?? '—'}`, X, 50, { width: W, align: 'right' });

    let y = 96;
    const kv = (label: string, value: string, x: number, w: number, yy: number) => {
      doc.font('r').fontSize(8).fillColor(MUTED).text(label.toUpperCase(), x, yy, { width: w });
      doc.font('b').fontSize(10).fillColor(INK).text(value || '—', x, yy + 11, { width: w });
    };
    kv(t.company, loc(r.company_name, r.company_name_vi), X, W * 0.5, y);
    kv(t.status, t.st[r.status] ?? r.status, X + W * 0.5, W * 0.25, y);
    kv(t.submitted, dt(r.submitted_at, lang), X + W * 0.75, W * 0.25, y);
    y += 38;
    kv(t.requester, clean(r.requester_name), X, W * 0.5, y);
    kv(t.dept, r.department_name ? loc(r.department_name, r.department_name_vi) : '', X + W * 0.5, W * 0.5, y);
    y += 38;
    doc.moveTo(X, y).lineTo(X + W, y).strokeColor('#e2e8f0').lineWidth(1).stroke();
    y += 10;
    doc.font('b').fontSize(13).fillColor(NAVY).text(r.title, X, y, { width: W });
    y = doc.y + 8;
    kv(t.payee, r.payee_name ?? '', X, W * 0.4, y);
    kv(t.bank, r.payee_bank ?? '', X + W * 0.4, W * 0.35, y);
    kv(t.account, r.payee_account ?? '', X + W * 0.75, W * 0.25, y);
    y += 40;

    // Lines table
    const cols = [W * 0.22, W * 0.34, W * 0.17, W * 0.09, W * 0.18];
    const head = [t.category, t.description, t.exVat, t.vat, t.total];
    doc.rect(X, y, W, 20).fill(TEAL);
    let cx = X;
    head.forEach((h, i) => { doc.font('b').fontSize(8.5).fillColor('#fff').text(h, cx + 5, y + 6, { width: cols[i] - 10, align: i >= 2 ? 'right' : 'left' }); cx += cols[i]; });
    y += 20;
    r.lines.forEach((l: any, idx: number) => {
      const vals = [l.category_name ? loc(l.category_name, l.category_name_vi) : '—', l.description, money(l.amount, lang), `${Number(l.vat_rate)}%`, money(l.amount * (1 + Number(l.vat_rate) / 100), lang)];
      const h = Math.max(...vals.map((v, i) => doc.font('r').fontSize(9).heightOfString(v, { width: cols[i] - 10 }))) + 10;
      if (idx % 2) doc.rect(X, y, W, h).fill('#f1f7f8');
      let x = X;
      vals.forEach((v, i) => { doc.font('r').fontSize(9).fillColor(INK).text(v, x + 5, y + 5, { width: cols[i] - 10, align: i >= 2 ? 'right' : 'left' }); x += cols[i]; });
      y += h;
    });
    doc.moveTo(X, y).lineTo(X + W, y).strokeColor(NAVY).lineWidth(1.2).stroke();
    y += 8;
    doc.font('b').fontSize(11).fillColor(NAVY).text(t.grand, X, y + 2, { width: W * 0.5 });
    doc.font('b').fontSize(14).fillColor(TEAL).text(money(r.total_amount, lang), X + W * 0.4, y, { width: W * 0.6, align: 'right' });
    y += 34;

    if (r.status === 'paid') {
      doc.roundedRect(X, y, W, 34, 6).fill('#ecfdf5');
      doc.font('b').fontSize(9.5).fillColor('#047857').text(`${t.paid}: ${dt(r.paid_at, lang)}   ·   ${t.voucher}: ${r.voucher_no ?? '—'}   ·   ${t.paidBy}: ${clean(r.paid_by_name)}`, X + 10, y + 12, { width: W - 20 });
      y += 46;
    } else if (r.accountant_name) {
      doc.font('r').fontSize(9).fillColor(MUTED).text(`${t.accountant}: ${clean(r.accountant_name)}`, X, y);
      y += 18;
    }

    // Approval trail
    doc.font('b').fontSize(11).fillColor(NAVY).text(t.approvals, X, y);
    y += 18;
    const sc = [W * 0.08, W * 0.27, W * 0.27, W * 0.14, W * 0.24];
    doc.rect(X, y, W, 18).fill('#e2eef1');
    cx = X;
    [t.step, t.approver, t.decision, t.time, t.note].forEach((h, i) => { doc.font('b').fontSize(8).fillColor(NAVY).text(h, cx + 5, y + 5, { width: sc[i] - 8 }); cx += sc[i]; });
    y += 18;
    for (const s of r.steps.filter((x: any) => x.status !== 'skipped')) {
      const label = lang === 'vi' ? TYPE_LABEL[s.approver_type as keyof typeof TYPE_LABEL].vi : TYPE_LABEL[s.approver_type as keyof typeof TYPE_LABEL].en;
      const who = s.acted_name ? `${clean(s.acted_name)}${s.on_behalf_name ? ` (${t.onBehalf} ${clean(s.on_behalf_name)})` : ''}` : (s.approvers ?? []).map(clean).join(', ') || '—';
      const vals = [String(s.step_no), `${label}\n${who}`, t.dec[s.status] ?? s.status, dt(s.acted_at, lang), s.note ?? ''];
      const h = Math.max(...vals.map((v, i) => doc.font('r').fontSize(8.5).heightOfString(v, { width: sc[i] - 8 }))) + 8;
      if (y + h > doc.page.height - 150) { doc.addPage(); y = 42; }
      let x = X;
      vals.forEach((v, i) => { doc.font(i === 2 ? 'b' : 'r').fontSize(8.5).fillColor(s.status === 'rejected' ? '#b91c1c' : INK).text(v, x + 5, y + 4, { width: sc[i] - 8 }); x += sc[i]; });
      y += h;
      doc.moveTo(X, y).lineTo(X + W, y).strokeColor('#e2e8f0').lineWidth(0.6).stroke();
    }

    // Signatures
    const sy = Math.max(y + 36, doc.page.height - 170);
    if (sy > doc.page.height - 100) doc.addPage();
    const yy = sy > doc.page.height - 100 ? 60 : sy;
    [t.signRequester, t.signApprover, t.signAccountant].forEach((s, i) => {
      const x = X + (W / 3) * i;
      doc.font('b').fontSize(9).fillColor(INK).text(s, x, yy, { width: W / 3, align: 'center' });
      doc.font('r').fontSize(8).fillColor(MUTED).text(lang === 'vi' ? '(Ký, ghi rõ họ tên)' : '(Sign and print name)', x, yy + 12, { width: W / 3, align: 'center' });
    });
    doc.page.margins.bottom = 0; // cho phép chân trang nằm sát đáy mà không sinh trang mới
    doc.font('r').fontSize(7.5).fillColor(MUTED).text(`${t.printed}: ${dt(new Date(), lang)} · MEGA Payment`, X, doc.page.height - 36, { width: W, align: 'center' });

    doc.end();
    const buf = await done;
    return reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `inline; filename="${(r.code ?? 'request').replace(/[^\w.-]/g, '_')}.pdf"`).send(buf);
  });
}
