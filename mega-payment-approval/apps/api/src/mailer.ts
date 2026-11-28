import nodemailer, { type Transporter } from 'nodemailer';
import type { PoolClient } from 'pg';
import { config } from './config.js';
import { one, pool, query } from './db.js';

type Db = Pick<PoolClient, 'query'>;
export type TemplateCode =
  | 'approval_request' | 'request_approved' | 'request_to_accounting' | 'request_returned'
  | 'request_rejected' | 'request_assigned' | 'request_paid' | 'sla_reminder' | 'sla_escalation' | 'accounting_reminder';

interface TplDef { code: TemplateCode; name: string; subject_en: string; body_en: string; subject_vi: string; body_vi: string }

const QUICK_EN = '{{#quick_link}}\n\nQuick action with your PIN (no sign-in needed, link works once):\n{{quick_link}}{{/quick_link}}';
const QUICK_VI = '{{#quick_link}}\n\nXử lý nhanh bằng mã PIN (không cần đăng nhập, liên kết dùng một lần):\n{{quick_link}}{{/quick_link}}';
const FOOT_EN = '\n\nThis is an automated message from MEGA Payment. Please do not reply.';
const FOOT_VI = '\n\nĐây là email tự động từ hệ thống MEGA Payment. Vui lòng không trả lời.';

export const DEFAULT_TEMPLATES: TplDef[] = [
  {
    code: 'approval_request', name: 'Approval requested (to next approver)',
    subject_en: '[Action needed] Approve payment request {{code}} – {{amount}}',
    body_en: 'Dear {{recipient}},\n\n{{requester}} has submitted a payment request that is waiting for your approval.\n\nRequest: {{code}} – {{title}}\nCompany: {{company}}\nAmount: {{amount}}\nYour step: {{step}}\n\nReview and approve here:\n{{link}}' + QUICK_EN + FOOT_EN,
    subject_vi: '[Cần xử lý] Duyệt đề nghị thanh toán {{code}} – {{amount}}',
    body_vi: 'Kính gửi {{recipient}},\n\n{{requester}} đã gửi một đề nghị thanh toán đang chờ anh/chị duyệt.\n\nPhiếu: {{code}} – {{title}}\nCông ty: {{company}}\nSố tiền: {{amount}}\nBước của anh/chị: {{step}}\n\nXem và duyệt tại:\n{{link}}' + QUICK_VI + FOOT_VI,
  },
  {
    code: 'request_approved', name: 'Request fully approved (to requester)',
    subject_en: 'Your payment request {{code}} has been approved',
    body_en: 'Dear {{recipient}},\n\nYour payment request {{code}} – {{title}} ({{amount}}) has completed all approval steps and was sent to accounting.\n\nTrack it here:\n{{link}}' + FOOT_EN,
    subject_vi: 'Đề nghị thanh toán {{code}} của bạn đã được duyệt',
    body_vi: 'Kính gửi {{recipient}},\n\nĐề nghị thanh toán {{code}} – {{title}} ({{amount}}) đã hoàn tất các cấp duyệt và được chuyển cho kế toán.\n\nTheo dõi tại:\n{{link}}' + FOOT_VI,
  },
  {
    code: 'request_to_accounting', name: 'Approved request ready for accounting',
    subject_en: '[Accounting] Approved payment {{code}} – {{amount}}',
    body_en: 'Dear {{recipient}},\n\nPayment request {{code}} – {{title}} from {{requester}} ({{company}}) was approved and is ready for payment processing.\nAmount: {{amount}}\n\nOpen it here:\n{{link}}' + FOOT_EN,
    subject_vi: '[Kế toán] Phiếu đã duyệt {{code}} – {{amount}}',
    body_vi: 'Kính gửi {{recipient}},\n\nĐề nghị thanh toán {{code}} – {{title}} của {{requester}} ({{company}}) đã được duyệt và sẵn sàng để thanh toán.\nSố tiền: {{amount}}\n\nMở phiếu tại:\n{{link}}' + FOOT_VI,
  },
  {
    code: 'request_returned', name: 'Request returned for changes (to requester)',
    subject_en: 'Payment request {{code}} was returned – changes needed',
    body_en: 'Dear {{recipient}},\n\n{{actor}} returned your payment request {{code}} – {{title}} for changes.\n\nReason: {{note}}\n\nYou can edit and resubmit it here:\n{{link}}' + FOOT_EN,
    subject_vi: 'Đề nghị thanh toán {{code}} bị trả lại – cần chỉnh sửa',
    body_vi: 'Kính gửi {{recipient}},\n\n{{actor}} đã trả lại đề nghị thanh toán {{code}} – {{title}} để chỉnh sửa.\n\nLý do: {{note}}\n\nBạn có thể chỉnh sửa và gửi lại tại:\n{{link}}' + FOOT_VI,
  },
  {
    code: 'request_rejected', name: 'Request rejected (to requester)',
    subject_en: 'Payment request {{code}} was rejected',
    body_en: 'Dear {{recipient}},\n\n{{actor}} rejected your payment request {{code}} – {{title}}.\n\nReason: {{note}}\n\nIf the issue is resolved you can edit and resubmit it here:\n{{link}}' + FOOT_EN,
    subject_vi: 'Đề nghị thanh toán {{code}} bị từ chối',
    body_vi: 'Kính gửi {{recipient}},\n\n{{actor}} đã từ chối đề nghị thanh toán {{code}} – {{title}}.\n\nLý do: {{note}}\n\nNếu đã khắc phục, bạn có thể chỉnh sửa và gửi lại tại:\n{{link}}' + FOOT_VI,
  },
  {
    code: 'request_assigned', name: 'Request assigned to accountant',
    subject_en: '[Accounting] You were assigned payment {{code}}',
    body_en: 'Dear {{recipient}},\n\n{{actor}} assigned payment request {{code}} – {{title}} ({{amount}}) to you.\n\nOpen it here:\n{{link}}' + FOOT_EN,
    subject_vi: '[Kế toán] Bạn được phân công phiếu {{code}}',
    body_vi: 'Kính gửi {{recipient}},\n\n{{actor}} đã phân công đề nghị thanh toán {{code}} – {{title}} ({{amount}}) cho bạn.\n\nMở phiếu tại:\n{{link}}' + FOOT_VI,
  },
  {
    code: 'request_paid', name: 'Payment completed (to requester)',
    subject_en: 'Payment request {{code}} has been paid',
    body_en: 'Dear {{recipient}},\n\nAccounting has completed payment for {{code}} – {{title}} ({{amount}}).\nVoucher no.: {{voucher}}\n\nDetails:\n{{link}}' + FOOT_EN,
    subject_vi: 'Đề nghị thanh toán {{code}} đã được chi',
    body_vi: 'Kính gửi {{recipient}},\n\nKế toán đã hoàn tất thanh toán {{code}} – {{title}} ({{amount}}).\nSố chứng từ: {{voucher}}\n\nChi tiết:\n{{link}}' + FOOT_VI,
  },
  {
    code: 'sla_reminder', name: 'Reminder: approval overdue (to approver)',
    subject_en: '[Reminder] {{code}} has been waiting {{waiting}} for your approval',
    body_en: 'Dear {{recipient}},\n\nPayment request {{code}} – {{title}} from {{requester}} ({{amount}}) has been waiting {{waiting}} at your step ({{step}}).\n\nPlease review it:\n{{link}}' + QUICK_EN + FOOT_EN,
    subject_vi: '[Nhắc] Phiếu {{code}} đã chờ anh/chị duyệt {{waiting}}',
    body_vi: 'Kính gửi {{recipient}},\n\nĐề nghị thanh toán {{code}} – {{title}} của {{requester}} ({{amount}}) đã chờ {{waiting}} ở bước của anh/chị ({{step}}).\n\nVui lòng xem xét:\n{{link}}' + QUICK_VI + FOOT_VI,
  },
  {
    code: 'sla_escalation', name: 'Escalation: approval overdue (to the next level)',
    subject_en: '[Escalation] {{code}} is stuck at "{{stage}}" for {{waiting}}',
    body_en: 'Dear {{recipient}},\n\nPayment request {{code}} – {{title}} from {{requester}} ({{company}}, {{amount}}) has been waiting {{waiting}} for "{{stage}}" and is overdue.\n\nFor your information or follow-up:\n{{link}}' + FOOT_EN,
    subject_vi: '[Báo cáo chậm] Phiếu {{code}} kẹt ở "{{stage}}" đã {{waiting}}',
    body_vi: 'Kính gửi {{recipient}},\n\nĐề nghị thanh toán {{code}} – {{title}} của {{requester}} ({{company}}, {{amount}}) đã chờ "{{stage}}" {{waiting}} và đang quá hạn.\n\nĐể anh/chị nắm thông tin hoặc đôn đốc:\n{{link}}' + FOOT_VI,
  },
  {
    code: 'accounting_reminder', name: 'Reminder: approved request not yet paid (to accounting)',
    subject_en: '[Reminder] {{code}} approved {{waiting}} ago and not paid yet – {{amount}}',
    body_en: 'Dear {{recipient}},\n\nPayment request {{code}} – {{title}} from {{requester}} ({{company}}) was approved {{waiting}} ago and is still waiting for payment.\nAmount: {{amount}}\n\nOpen it here:\n{{link}}' + FOOT_EN,
    subject_vi: '[Nhắc] Phiếu {{code}} đã duyệt {{waiting}} nhưng chưa chi – {{amount}}',
    body_vi: 'Kính gửi {{recipient}},\n\nĐề nghị thanh toán {{code}} – {{title}} của {{requester}} ({{company}}) đã được duyệt {{waiting}} trước và vẫn chờ chi.\nSố tiền: {{amount}}\n\nMở phiếu tại:\n{{link}}' + FOOT_VI,
  },
];

export async function ensureEmailTemplates() {
  for (const t of DEFAULT_TEMPLATES) {
    await query(
      `INSERT INTO email_templates (code,name,subject_en,body_en,subject_vi,body_vi) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (code) DO NOTHING`,
      [t.code, t.name, t.subject_en, t.body_en, t.subject_vi, t.body_vi],
    );
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function fill(tpl: string, vars: Record<string, string>) {
  // {{#name}}...{{/name}} blocks are kept only when the variable is not empty
  const withSections = tpl.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, k, inner) => (vars[k] ? inner : ''));
  return withSections.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => vars[k] ?? '');
}

export function toHtml(text: string) {
  const body = esc(text)
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#0b7f8f;font-weight:600">$1</a>')
    .replace(/\n/g, '<br>');
  return `<!doctype html><html><body style="margin:0;background:#f3f8fa;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0f1f2e">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(15,31,46,.08)">
<tr><td style="background:linear-gradient(135deg,#1fb0b5,#0f8199 45%,#1d3a78);padding:22px 28px;color:#fff;font-size:20px;font-weight:700">MEGA <span style="font-weight:400">We care</span> · Payment</td></tr>
<tr><td style="padding:28px;font-size:14px;line-height:1.65">${body}</td></tr></table></td></tr></table></body></html>`;
}

export const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(n)} ₫`;

export interface MailVars { [k: string]: string }

/** Đưa email vào hàng đợi cho 1 người nhận (ngôn ngữ theo hồ sơ người nhận). */
export async function enqueueEmail(db: Db, userId: number, code: TemplateCode, requestId: number | null, vars: MailVars) {
  const u = (await db.query('SELECT id, email, full_name, lang FROM users WHERE id=$1 AND active', [userId])).rows[0];
  if (!u) return;
  const t = (await db.query('SELECT * FROM email_templates WHERE code=$1', [code])).rows[0];
  if (!t) return;
  const lang: 'en' | 'vi' = u.lang === 'vi' ? 'vi' : 'en';
  const all: Record<string, string> = { ...vars, recipient: u.full_name.replace(/\s*\(.*\)/, '') };
  let tpl: string = t[`body_${lang}`];
  // Templates edited before quick-approve existed: add the quick link block automatically
  if (all.quick_link && !tpl.includes('quick_link')) tpl += lang === 'vi' ? QUICK_VI : QUICK_EN;
  let subject = fill(t[`subject_${lang}`], all);
  let body = fill(tpl, all);
  let to = u.email;
  if (config.mailRedirectTo) {
    // Trial mode: deliver everything to one mailbox and show who it was meant for
    to = config.mailRedirectTo;
    subject = `[TRIAL → ${u.email}] ${subject}`;
    body = `(Trial mode: this message was addressed to ${u.full_name} <${u.email}>)\n\n${body}`;
  }
  await db.query(
    `INSERT INTO email_logs (request_id, user_id, to_email, lang, template_code, subject, body, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [requestId, u.id, to, lang, code, subject, body, config.smtp.host ? 'queued' : 'logged'],
  );
}

export const requestLink = (id: number) => `${config.webUrl}/requests/${id}`;

let transporter: Transporter | null = null;
function getTransport() {
  if (!config.smtp.host) return null;
  transporter ??= nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  return transporter;
}

export async function processEmailQueue(limit = 20) {
  const tr = getTransport();
  if (!tr) return 0;
  const client = await pool.connect();
  let n = 0;
  try {
    await client.query('BEGIN');
    const rows = (await client.query(
      `SELECT * FROM email_logs WHERE status='queued' AND attempts < 3 ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED`, [limit])).rows;
    for (const r of rows) {
      try {
        await tr.sendMail({ from: config.smtp.from, to: r.to_email, subject: r.subject, text: r.body, html: toHtml(r.body) });
        await client.query(`UPDATE email_logs SET status='sent', attempts=attempts+1, sent_at=now(), error=NULL WHERE id=$1`, [r.id]);
        n++;
      } catch (e: any) {
        const failed = r.attempts + 1 >= 3;
        await client.query(`UPDATE email_logs SET status=$2, attempts=attempts+1, error=$3 WHERE id=$1`, [r.id, failed ? 'failed' : 'queued', String(e.message).slice(0, 500)]);
      }
    }
    await client.query('COMMIT');
  } catch {
    await client.query('ROLLBACK');
  } finally {
    client.release();
  }
  return n;
}

export function startEmailWorker() {
  setInterval(() => processEmailQueue().catch(() => {}), 10_000).unref();
}

export async function sendTestEmail(userId: number, code: TemplateCode) {
  const sample = { code: 'HCM-2026-00123', title: 'Sample payment request', requester: 'Nguyen Van An', amount: fmtVnd(96_000_000), company: 'MEGA We Care', link: config.webUrl, note: 'Sample note', actor: 'Le Van Hung', step: '1 / 3', voucher: 'PC-0001' };
  await enqueueEmail(pool, userId, code, null, sample);
  return one('SELECT id, status FROM email_logs ORDER BY id DESC LIMIT 1');
}
