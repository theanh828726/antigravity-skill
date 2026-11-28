import type PDFDocument from 'pdfkit';
import { TZ } from './tz.js';
import { vndWords } from './words.js';

const TEAL = '#0b7f8f', NAVY = '#1a2f66', INK = '#0f1f2e', MUTED = '#64748b', LINE = '#cbd5e1';
const clean = (n?: string | null) => (n ?? '').replace(/\s*\(.*\)/, '');
const money = (n: number, lang: string) => new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(Math.round(n));
const dt = (s: any, lang: string) => (s ? new Date(s).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone: TZ }) : '');
const dparts = (s: any) => {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(s ? new Date(s) : new Date());
  const g = (t: string) => f.find((x) => x.type === t)!.value;
  return { d: g('day'), m: g('month'), y: g('year') };
};
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const SIGN_ORDER = ['ceo', 'finance_director', 'branch_director', 'chief_accountant', 'dept_head'];
const SIGN_LABEL: Record<string, { vi: string; en: string }> = {
  ceo: { vi: 'TỔNG GIÁM ĐỐC', en: 'CEO' }, finance_director: { vi: 'GIÁM ĐỐC TÀI CHÍNH', en: 'FINANCE DIRECTOR' },
  branch_director: { vi: 'GIÁM ĐỐC', en: 'DIRECTOR' }, chief_accountant: { vi: 'KẾ TOÁN TRƯỞNG', en: 'CHIEF ACCOUNTANT' },
  dept_head: { vi: 'TRƯỞNG BỘ PHẬN', en: 'DEPARTMENT HEAD' }, requester: { vi: 'NGƯỜI TRÌNH', en: 'SUBMITTED BY' },
};

/** "Giấy đề nghị thanh toán" (Dong A form) as a printable A4 page. */
export function drawSlip(doc: InstanceType<typeof PDFDocument>, r: any, lang: 'en' | 'vi') {
  const vi = lang === 'vi';
  const X = 42, W = doc.page.width - 84;
  const companyName = (vi && r.company_name_vi ? r.company_name_vi : r.company_name) as string;
  const dept = vi && r.department_name_vi ? r.department_name_vi : r.department_name;
  const data = r.form_data ?? {};
  const commit = (r.template_fields ?? []).find((f: any) => f.key === 'commitment');
  const commitText = commit ? (vi && commit.label_vi ? commit.label_vi : commit.label) : '';

  doc.rect(0, 0, doc.page.width, 8).fill(TEAL);
  doc.font('b').fontSize(11).fillColor(NAVY).text(companyName.toUpperCase(), X, 30, { width: W * 0.62 });
  doc.font('r').fontSize(8.5).fillColor(MUTED).text(`${vi ? 'Số phiếu' : 'No.'}: ${r.code ?? '—'}`, X, 30, { width: W, align: 'right' });
  const stat: Record<string, [string, string]> = { draft: ['Nháp', 'Draft'], pending: ['Chờ duyệt', 'Pending approval'], returned: ['Trả lại', 'Returned'], rejected: ['Từ chối', 'Rejected'], approved: ['Đã duyệt', 'Approved'], paid: ['Đã chi', 'Paid'], cancelled: ['Đã huỷ', 'Cancelled'] };
  doc.text(`${vi ? 'Trạng thái' : 'Status'}: ${(stat[r.status] ?? [r.status, r.status])[vi ? 0 : 1]}`, X, 43, { width: W, align: 'right' });

  doc.font('b').fontSize(18).fillColor(INK).text(vi ? 'GIẤY ĐỀ NGHỊ THANH TOÁN' : 'PAYMENT REQUEST', X, 78, { width: W, align: 'center' });
  doc.moveTo(X + W * 0.35, 104).lineTo(X + W * 0.65, 104).strokeColor(TEAL).lineWidth(1.5).stroke();

  let y = 122;
  const row = (label: string, value: string, bold = true) => {
    doc.font('r').fontSize(10).fillColor(MUTED).text(label, X, y, { continued: true });
    doc.font(bold ? 'b' : 'r').fillColor(INK).text(` ${value || '…………………………'}`, { width: W });
    y = doc.y + 6;
  };
  row(vi ? 'Kính gửi:' : 'To:', vi ? 'Ban Giám đốc chi nhánh' : 'Branch Management');
  doc.font('r').fontSize(10).fillColor(MUTED).text(vi ? 'Tôi tên là:' : 'I am:', X, y, { continued: true }).font('b').fillColor(INK).text(` ${clean(r.requester_name)}`, { continued: true })
    .font('r').fillColor(MUTED).text(`      ${vi ? 'Thuộc bộ phận:' : 'Department:'}`, { continued: true }).font('b').fillColor(INK).text(` ${dept ?? '…………'}`);
  y = doc.y + 6;
  row(vi ? 'Đề nghị thanh toán tổng số tiền:' : 'Requesting payment of a total of:', `${money(r.total_amount, lang)} VNĐ`);
  row(vi ? 'Bằng chữ:' : 'In words:', vndWords(r.total_amount, lang), false);
  row(vi ? 'Lý do thanh toán:' : 'Reason for payment:', data.reason ?? '');
  row(vi ? 'Mã chi phí:' : 'Cost code:', data.cost_code ?? '');
  if (r.payee_name) row(vi ? 'Đơn vị thụ hưởng:' : 'Payee:', [r.payee_name, r.payee_bank, r.payee_account].filter(Boolean).join(' – '), false);

  y += 6;
  doc.font('b').fontSize(11).fillColor(NAVY).text(vi ? 'BẢNG KÊ THANH TOÁN' : 'PAYMENT SCHEDULE', X, y, { width: W, align: 'center' });
  y = doc.y + 8;
  const cols = [W * 0.09, W * 0.62, W * 0.29];
  doc.rect(X, y, W, 22).fill(TEAL);
  [[vi ? 'STT' : 'No.', 'center'], [vi ? 'Nội dung thanh toán' : 'Payment description', 'left'], [vi ? 'Số tiền (VNĐ)' : 'Amount (VND)', 'right']].forEach(([h, al], i) => {
    doc.font('b').fontSize(9).fillColor('#fff').text(h as string, X + cols.slice(0, i).reduce((a, b) => a + b, 0) + 6, y + 7, { width: cols[i] - 12, align: al as any });
  });
  y += 22;
  r.lines.forEach((l: any, idx: number) => {
    const total = l.amount * (1 + Number(l.vat_rate) / 100);
    const text = l.description + (Number(l.vat_rate) ? `  (${vi ? 'đã gồm VAT' : 'incl. VAT'} ${Number(l.vat_rate)}%)` : '');
    const h = doc.font('r').fontSize(9.5).heightOfString(text, { width: cols[1] - 12 }) + 12;
    if (idx % 2) doc.rect(X, y, W, h).fill('#f1f7f8');
    doc.font('r').fontSize(9.5).fillColor(INK).text(String(idx + 1), X + 6, y + 6, { width: cols[0] - 12, align: 'center' });
    doc.text(text, X + cols[0] + 6, y + 6, { width: cols[1] - 12 });
    doc.text(money(total, lang), X + cols[0] + cols[1] + 6, y + 6, { width: cols[2] - 12, align: 'right' });
    y += h;
  });
  doc.moveTo(X, y).lineTo(X + W, y).strokeColor(NAVY).lineWidth(1.2).stroke();
  doc.font('b').fontSize(10.5).fillColor(INK).text(vi ? 'Tổng cộng:' : 'Total:', X + 6, y + 8, { width: cols[0] + cols[1] - 12, align: 'right' });
  doc.fillColor(TEAL).text(money(r.total_amount, lang), X + cols[0] + cols[1] + 6, y + 8, { width: cols[2] - 12, align: 'right' });
  y += 34;

  if (commitText) {
    doc.font('r').fontSize(9).fillColor(MUTED).text(`${data.commitment ? '☑' : '☐'} ${commitText}`, X, y, { width: W });
    y = doc.y + 10;
  }
  doc.font('b').fontSize(10).fillColor(INK).text(vi ? 'Trân trọng kính trình!' : 'Respectfully submitted.', X, y, { width: W });
  y = doc.y + 4;
  const p = dparts(r.submitted_at);
  const place = r.company_address || 'TP.HCM';
  doc.font('r').fontSize(10).fillColor(INK).text(vi ? `${place}, ngày ${p.d} tháng ${p.m} năm ${p.y}` : `${place}, ${Number(p.d)} ${MONTHS_EN[Number(p.m) - 1]} ${p.y}`, X, y, { width: W, align: 'right' });
  y = doc.y + 14;

  // Signature blocks: highest authority first, requester last (as on the paper form)
  const present = new Set((r.steps ?? []).filter((s: any) => s.status !== 'skipped').map((s: any) => s.approver_type));
  const order = [...SIGN_ORDER.filter((t) => present.has(t)), 'requester'];
  const bw = W / order.length;
  if (y > doc.page.height - 170) { doc.addPage(); y = 60; }
  order.forEach((t, i) => {
    const x = X + bw * i;
    doc.font('b').fontSize(9).fillColor(INK).text(SIGN_LABEL[t][vi ? 'vi' : 'en'], x, y, { width: bw, align: 'center' });
    const isTop = i === 0 && t !== 'requester';
    doc.font('r').fontSize(8).fillColor(MUTED).text(t === 'requester' ? (vi ? 'Trình' : 'Submitted') : isTop ? (vi ? 'Duyệt' : 'Approved') : (vi ? 'Trình' : 'Reviewed'), x, y + 12, { width: bw, align: 'center' });
    const box = { x: x + 8, y: y + 28, w: bw - 16, h: 74 };
    doc.roundedRect(box.x, box.y, box.w, box.h, 4).strokeColor(LINE).lineWidth(0.8).stroke();
    if (t === 'requester') {
      doc.font('b').fontSize(8.5).fillColor(INK).text(clean(r.requester_name), box.x + 4, box.y + 22, { width: box.w - 8, align: 'center' });
      doc.font('r').fontSize(7.5).fillColor(MUTED).text(dt(r.submitted_at, lang), box.x + 4, box.y + 36, { width: box.w - 8, align: 'center' });
    } else {
      const s = (r.steps ?? []).find((x: any) => x.approver_type === t && x.status === 'approved');
      if (s) {
        doc.font('b').fontSize(8).fillColor('#047857').text(`✓ ${vi ? 'Đã duyệt điện tử' : 'Approved electronically'}`, box.x + 4, box.y + 12, { width: box.w - 8, align: 'center' });
        doc.font('b').fontSize(8.5).fillColor(INK).text(clean(s.acted_name), box.x + 4, box.y + 26, { width: box.w - 8, align: 'center' });
        if (s.on_behalf_name) doc.font('r').fontSize(7).fillColor(MUTED).text(`(${vi ? 'duyệt thay' : 'on behalf of'} ${clean(s.on_behalf_name)})`, box.x + 4, doc.y, { width: box.w - 8, align: 'center' });
        doc.font('r').fontSize(7.5).fillColor(MUTED).text(dt(s.acted_at, lang), box.x + 4, doc.y + 1, { width: box.w - 8, align: 'center' });
      }
    }
  });
  if (r.status === 'paid') {
    const py = y + 112;
    doc.roundedRect(X, py, W, 26, 5).fill('#ecfdf5');
    doc.font('b').fontSize(9).fillColor('#047857').text(`${vi ? 'Đã chi' : 'Paid'}: ${dt(r.paid_at, lang)}   ·   ${vi ? 'Số chứng từ' : 'Voucher no.'}: ${r.voucher_no ?? '—'}   ·   ${vi ? 'Người chi' : 'Paid by'}: ${clean(r.paid_by_name)}`, X + 10, py + 9, { width: W - 20 });
  }
  doc.page.margins.bottom = 0;
  doc.font('r').fontSize(7.5).fillColor(MUTED).text(`${vi ? 'Phiếu điện tử, chữ ký là xác nhận bằng mã PIN của người duyệt' : 'Electronic document; approvals are confirmed with the approver’s PIN'} · MEGA Payment`, X, doc.page.height - 34, { width: W, align: 'center' });
}
