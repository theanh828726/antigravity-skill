import type { FastifyInstance } from 'fastify';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { pool, query } from './db.js';
import { requireAuth, type AuthUser } from './auth.js';
import { HttpError } from './workflow.js';
import { langOf, type Lang } from './i18n.js';
import { localDate, localDayStartSql, localMonthSql, localMonthStart } from './tz.js';

/** Các công ty người dùng được xem báo cáo/dashboard: Admin, CEO, Giám đốc Tài chính (toàn bộ vai trò đó), Giám đốc chi nhánh (chi nhánh mình). */
export function reportableCompanies(u: AuthUser): number[] {
  return u.companies.filter((c) => u.isAdmin || c.roles.some((r) => ['ceo', 'finance_director', 'branch_director'].includes(r))).map((c) => c.id);
}

const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const filterSchema = z.object({
  companyId: z.string().default('all'),
  from: z.string().regex(dateRe).optional(),
  to: z.string().regex(dateRe).optional(),
  departmentCode: z.string().optional(),
});

export interface Filters { companyIds: number[]; from: string; to: string; dept: string | null; multi: boolean }

export function parseFilters(user: AuthUser, raw: unknown): Filters {
  const f = filterSchema.safeParse(raw);
  if (!f.success) throw new HttpError(400, 'Invalid parameters');
  const allowed = reportableCompanies(user);
  if (!allowed.length) throw new HttpError(403, 'Not authorised to view this report');
  let ids = allowed;
  if (f.data.companyId !== 'all') {
    const id = Number(f.data.companyId);
    if (!allowed.includes(id)) throw new HttpError(403, 'Not authorised to view this report');
    ids = [id];
  }
  const to = f.data.to ?? localDate();
  const defFrom = localMonthStart(5);
  return { companyIds: ids, from: f.data.from ?? defFrom, to, dept: f.data.departmentCode || null, multi: ids.length > 1 };
}

const SPEND = `('pending','approved','paid')`;
/** WHERE cho bảng payment_requests (alias pr) */
const reqWhere = (alias = 'pr') => `${alias}.company_id = ANY($1) AND ${alias}.submitted_at >= ${localDayStartSql('$2::date')} AND ${alias}.submitted_at < ${localDayStartSql('$3::date + 1')}
  AND ($4::text IS NULL OR ${alias}.department_id IN (SELECT id FROM departments WHERE code=$4))`;
const args = (f: Filters) => [f.companyIds, f.from, f.to, f.dept];

/** CTE: dòng chi tiêu + ngân sách theo (công ty, phòng ban[code], hạng mục, tháng) */
const LINES_CTE = `
  ln_raw AS MATERIALIZED (
    SELECT pr.company_id, dd.code AS dept_code, l.category_id, ${localMonthSql('pr.submitted_at')} AS m, pr.status,
           round(l.amount * (1 + l.vat_rate/100)) AS total
      FROM request_lines l JOIN payment_requests pr ON pr.id=l.request_id JOIN departments dd ON dd.id=pr.department_id
     WHERE pr.status IN ${SPEND} AND ${reqWhere()}
  ),
  -- pre-aggregated once: the queries below join against this small set instead of re-scanning every line
  ln AS MATERIALIZED (
    SELECT company_id, dept_code, category_id, m, status, sum(total) AS total FROM ln_raw GROUP BY company_id, dept_code, category_id, m, status
  ),
  bg AS MATERIALIZED (
    SELECT b.company_id, dd.code AS dept_code, b.category_id, make_date(b.year,b.month,1) AS m, b.amount
      FROM budgets b JOIN departments dd ON dd.id=b.department_id
     WHERE b.company_id = ANY($1) AND make_date(b.year,b.month,1) BETWEEN date_trunc('month',$2::date)::date AND $3::date
       AND ($4::text IS NULL OR dd.code=$4)
  )`;

export async function loadDashboard(f: Filters) {
  const a = args(f);
  const [kpi] = await query<any>(
    `SELECT count(*) FILTER (WHERE pr.status IN ${SPEND})::int AS total_count,
            COALESCE(sum(pr.total_amount) FILTER (WHERE pr.status IN ${SPEND}),0) AS total_amount,
            COALESCE(sum(pr.total_amount) FILTER (WHERE pr.status='paid'),0) AS paid_amount, count(*) FILTER (WHERE pr.status='paid')::int AS paid_count,
            COALESCE(sum(pr.total_amount) FILTER (WHERE pr.status='pending'),0) AS pending_amount, count(*) FILTER (WHERE pr.status='pending')::int AS pending_count,
            COALESCE(sum(pr.total_amount) FILTER (WHERE pr.status='approved'),0) AS approved_amount, count(*) FILTER (WHERE pr.status='approved')::int AS approved_count,
            count(*) FILTER (WHERE pr.over_budget AND pr.status IN ${SPEND})::int AS over_budget_count,
            avg(extract(epoch FROM pr.approved_at - pr.submitted_at)/3600) FILTER (WHERE pr.approved_at IS NOT NULL) AS avg_hours_approve,
            avg(extract(epoch FROM pr.paid_at - pr.submitted_at)/3600) FILTER (WHERE pr.paid_at IS NOT NULL) AS avg_hours_pay,
            avg(extract(epoch FROM pr.paid_at - pr.approved_at)/3600) FILTER (WHERE pr.paid_at IS NOT NULL AND pr.approved_at IS NOT NULL) AS avg_hours_accounting
       FROM payment_requests pr WHERE ${reqWhere()}`, a);

  const statusCounts = await query<any>(
    `SELECT pr.status, count(*)::int AS n, COALESCE(sum(pr.total_amount),0) AS amount FROM payment_requests pr
      WHERE ${reqWhere()} AND pr.status <> 'draft' GROUP BY pr.status`, a);

  const byDepartment = await query<any>(
    `WITH ${LINES_CTE}
     SELECT d.code, min(d.name) AS name, min(d.name_vi) AS name_vi,
            COALESCE(s.spend,0) AS spend, COALESCE(s.actual,0) AS actual, COALESCE(s.pending,0) AS pending,
            COALESCE(b.budget,0) AS budget, COALESCE(s.budgeted_spend,0) AS budgeted_spend
       FROM departments d
       LEFT JOIN (SELECT dept_code, sum(total) AS spend, sum(total) FILTER (WHERE status IN ('approved','paid')) AS actual,
                         sum(total) FILTER (WHERE status='pending') AS pending,
                         sum(total) FILTER (WHERE EXISTS (SELECT 1 FROM bg WHERE bg.company_id=ln.company_id AND bg.dept_code=ln.dept_code AND bg.category_id=ln.category_id AND bg.m=ln.m)) AS budgeted_spend
                    FROM ln GROUP BY dept_code) s ON s.dept_code=d.code
       LEFT JOIN (SELECT dept_code, sum(amount) AS budget FROM bg GROUP BY dept_code) b ON b.dept_code=d.code
      WHERE d.company_id = ANY($1) AND ($4::text IS NULL OR d.code=$4)
      GROUP BY d.code, s.spend, s.actual, s.pending, b.budget, s.budgeted_spend
     HAVING COALESCE(s.spend,0) > 0 OR COALESCE(b.budget,0) > 0
      ORDER BY COALESCE(s.spend,0) DESC`, a);

  const byCategory = await query<any>(
    `WITH ${LINES_CTE}
     SELECT ec.id, ec.name, ec.name_vi, COALESCE(s.spend,0) AS spend, COALESCE(b.budget,0) AS budget
       FROM expense_categories ec
       LEFT JOIN (SELECT category_id, sum(total) AS spend FROM ln GROUP BY category_id) s ON s.category_id=ec.id
       LEFT JOIN (SELECT category_id, sum(amount) AS budget FROM bg GROUP BY category_id) b ON b.category_id=ec.id
      WHERE COALESCE(s.spend,0) > 0 ORDER BY s.spend DESC`, a);

  const monthly = await query<any>(
    `WITH ${LINES_CTE},
     ms AS (SELECT generate_series(date_trunc('month',$2::date), date_trunc('month',$3::date), interval '1 month')::date AS m)
     SELECT ms.m AS month,
            COALESCE((SELECT sum(total) FROM ln WHERE ln.m=ms.m AND status IN ('approved','paid')),0) AS actual,
            COALESCE((SELECT sum(total) FROM ln WHERE ln.m=ms.m AND status='pending'),0) AS pending,
            COALESCE((SELECT sum(amount) FROM bg WHERE bg.m=ms.m),0) AS budget
       FROM ms ORDER BY ms.m`, a);

  const overBudget = await query<any>(
    `WITH ${LINES_CTE}
     SELECT x.company_id, c.code AS company_code, x.dept_code, d.name AS department_name, d.name_vi AS department_name_vi,
            ec.name AS category_name, ec.name_vi AS category_name_vi, x.m AS month, x.spend, x.budget, x.spend - x.budget AS over
       FROM (SELECT bg.company_id, bg.dept_code, bg.category_id, bg.m, bg.amount AS budget,
                    COALESCE((SELECT sum(total) FROM ln WHERE ln.company_id=bg.company_id AND ln.dept_code=bg.dept_code AND ln.category_id=bg.category_id AND ln.m=bg.m),0) AS spend
               FROM bg) x
       JOIN companies c ON c.id=x.company_id
       JOIN departments d ON d.company_id=x.company_id AND d.code=x.dept_code
       JOIN expense_categories ec ON ec.id=x.category_id
      WHERE x.spend > x.budget ORDER BY x.spend - x.budget DESC LIMIT 8`, a);

  const perStep = await query<any>(
    `SELECT rs.approver_type, count(*)::int AS n,
            avg(extract(epoch FROM rs.acted_at - rs.activated_at)/3600) AS avg_h,
            percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM rs.acted_at - rs.activated_at)/3600) AS median_h
       FROM request_steps rs JOIN payment_requests pr ON pr.id=rs.request_id
      WHERE rs.acted_at IS NOT NULL AND rs.activated_at IS NOT NULL AND rs.status IN ('approved','returned','rejected') AND ${reqWhere()}
      GROUP BY rs.approver_type`, a);

  const distribution = await query<any>(
    `SELECT bucket, count(*)::int AS n FROM (
       SELECT CASE WHEN h < 4 THEN 0 WHEN h < 24 THEN 1 WHEN h < 72 THEN 2 WHEN h < 168 THEN 3 ELSE 4 END AS bucket
         FROM (SELECT extract(epoch FROM pr.approved_at - pr.submitted_at)/3600 AS h FROM payment_requests pr
                WHERE pr.approved_at IS NOT NULL AND ${reqWhere()}) t) b GROUP BY bucket ORDER BY bucket`, a);

  const slowest = await query<any>(
    `SELECT u.id, u.full_name, count(*)::int AS n, avg(extract(epoch FROM rs.acted_at - rs.activated_at)/3600) AS avg_h
       FROM request_steps rs JOIN payment_requests pr ON pr.id=rs.request_id JOIN users u ON u.id=rs.acted_by
      WHERE rs.acted_at IS NOT NULL AND rs.activated_at IS NOT NULL AND ${reqWhere()}
      GROUP BY u.id, u.full_name HAVING count(*) >= 3 ORDER BY avg_h DESC LIMIT 5`, a);

  const stuck = await query<any>(
    `SELECT pr.id, pr.code, pr.title, pr.total_amount, rs.approver_type, rs.activated_at, c.code AS company_code,
            extract(epoch FROM now() - rs.activated_at)/3600 AS waiting_h, u.full_name AS requester_name
       FROM request_steps rs JOIN payment_requests pr ON pr.id=rs.request_id AND pr.round=rs.round
       JOIN companies c ON c.id=pr.company_id JOIN users u ON u.id=pr.requester_id
      WHERE rs.status='pending' AND pr.status='pending' AND pr.company_id = ANY($1)
        AND ($2::text IS NULL OR pr.department_id IN (SELECT id FROM departments WHERE code=$2))
      ORDER BY rs.activated_at ASC LIMIT 8`, [f.companyIds, f.dept]);

  const byCompany = f.multi ? await query<any>(
    `SELECT c.id, c.code, c.name, c.name_vi, COALESCE(sum(pr.total_amount),0) AS spend, count(pr.id)::int AS n
       FROM companies c LEFT JOIN payment_requests pr ON pr.company_id=c.id AND pr.status IN ${SPEND}
            AND pr.submitted_at >= ${localDayStartSql('$2::date')} AND pr.submitted_at < ${localDayStartSql('$3::date + 1')}
            AND ($4::text IS NULL OR pr.department_id IN (SELECT id FROM departments WHERE code=$4))
      WHERE c.id = ANY($1) GROUP BY c.id ORDER BY spend DESC`, a) : [];

  const departments = await query<any>(`SELECT code, min(name) AS name, min(name_vi) AS name_vi FROM departments WHERE company_id = ANY($1) AND active GROUP BY code ORDER BY min(name)`, [f.companyIds]);

  return { filters: f, kpi, statusCounts, byDepartment, byCategory, monthly, overBudget, processing: { perStep, distribution, slowest, stuck }, byCompany, departments };
}

/* ======================= Báo cáo / xuất file ======================= */
async function summaryRows(f: Filters) {
  return query<any>(
    `WITH ${LINES_CTE},
     keys AS (SELECT DISTINCT company_id, dept_code, category_id FROM ln UNION SELECT DISTINCT company_id, dept_code, category_id FROM bg)
     SELECT c.code AS company_code, d.name AS department_name, d.name_vi AS department_name_vi, ec.name AS category_name, ec.name_vi AS category_name_vi,
            COALESCE((SELECT sum(amount) FROM bg WHERE bg.company_id=k.company_id AND bg.dept_code=k.dept_code AND bg.category_id=k.category_id),0) AS budget,
            COALESCE((SELECT sum(total) FROM ln WHERE ln.company_id=k.company_id AND ln.dept_code=k.dept_code AND ln.category_id=k.category_id AND status IN ('approved','paid')),0) AS actual,
            COALESCE((SELECT sum(total) FROM ln WHERE ln.company_id=k.company_id AND ln.dept_code=k.dept_code AND ln.category_id=k.category_id AND status='pending'),0) AS pending
       FROM keys k JOIN companies c ON c.id=k.company_id
       JOIN departments d ON d.company_id=k.company_id AND d.code=k.dept_code
       JOIN expense_categories ec ON ec.id=k.category_id
      ORDER BY c.code, d.name, ec.name`, args(f));
}

async function detailRows(f: Filters, limit = 20000) {
  return query<any>(
    `SELECT pr.id, pr.code, c.code AS company_code, d.name AS department_name, d.name_vi AS department_name_vi, u.full_name AS requester_name,
            pr.title, pr.payee_name, pr.total_amount, pr.status, pr.over_budget, pr.round, pr.submitted_at, pr.approved_at, pr.paid_at, pr.voucher_no,
            a.full_name AS accountant_name,
            extract(epoch FROM pr.approved_at - pr.submitted_at)/3600 AS hours_to_approve,
            extract(epoch FROM pr.paid_at - pr.submitted_at)/3600 AS hours_to_pay,
            (SELECT string_agg(DISTINCT ec.name, ', ') FROM request_lines l JOIN expense_categories ec ON ec.id=l.category_id WHERE l.request_id=pr.id) AS categories,
            (SELECT string_agg(DISTINCT ec.name_vi, ', ') FROM request_lines l JOIN expense_categories ec ON ec.id=l.category_id WHERE l.request_id=pr.id) AS categories_vi
       FROM payment_requests pr JOIN companies c ON c.id=pr.company_id JOIN users u ON u.id=pr.requester_id
       LEFT JOIN departments d ON d.id=pr.department_id LEFT JOIN users a ON a.id=pr.accountant_id
      WHERE pr.status <> 'draft' AND ${reqWhere()} ORDER BY pr.submitted_at DESC LIMIT ${limit}`, args(f));
}

const L = {
  en: {
    summary: 'Budget vs actual', requests: 'Requests', title: 'MEGA Payment – Expense report', period: 'Period', company: 'Company', dept: 'Department', all: 'All',
    h: { company: 'Company', department: 'Department', category: 'Category', budget: 'Budget', actual: 'Actual (approved + paid)', pending: 'Pending approval', total: 'Total committed', variance: 'Remaining / (over)', util: 'Utilisation',
      code: 'Code', requester: 'Requester', titleCol: 'Title', payee: 'Payee', amount: 'Amount (VND)', status: 'Status', over: 'Over budget', round: 'Attempt', submitted: 'Submitted', approved: 'Approved', paid: 'Paid', voucher: 'Voucher', accountant: 'Accountant', toApprove: 'Hours to approve', toPay: 'Hours to pay', categories: 'Categories' },
    status: { pending: 'Pending approval', approved: 'Approved', paid: 'Paid', returned: 'Returned', rejected: 'Rejected', cancelled: 'Cancelled', draft: 'Draft' } as Record<string, string>, yes: 'Yes', no: 'No',
  },
  vi: {
    summary: 'Ngân sách và thực chi', requests: 'Danh sách phiếu', title: 'MEGA Payment – Báo cáo chi phí', period: 'Kỳ báo cáo', company: 'Công ty', dept: 'Phòng ban', all: 'Tất cả',
    h: { company: 'Công ty', department: 'Phòng ban', category: 'Hạng mục', budget: 'Ngân sách', actual: 'Thực chi (đã duyệt + đã chi)', pending: 'Đang chờ duyệt', total: 'Tổng cam kết', variance: 'Còn lại / (vượt)', util: 'Tỷ lệ sử dụng',
      code: 'Mã phiếu', requester: 'Người đề nghị', titleCol: 'Nội dung', payee: 'Đơn vị thụ hưởng', amount: 'Số tiền (VND)', status: 'Trạng thái', over: 'Vượt ngân sách', round: 'Lần gửi', submitted: 'Ngày gửi', approved: 'Ngày duyệt', paid: 'Ngày chi', voucher: 'Số chứng từ', accountant: 'Kế toán', toApprove: 'Giờ đến khi duyệt', toPay: 'Giờ đến khi chi', categories: 'Hạng mục' },
    status: { pending: 'Chờ duyệt', approved: 'Đã duyệt', paid: 'Đã chi', returned: 'Trả lại', rejected: 'Từ chối', cancelled: 'Đã huỷ', draft: 'Nháp' } as Record<string, string>, yes: 'Có', no: 'Không',
  },
};

const TEAL = 'FF0B7F8F';
const NAVY = 'FF1A2F66';

function sheetHeader(ws: ExcelJS.Worksheet, lang: Lang, f: Filters, companyLabel: string, deptLabel: string, cols: number) {
  const t = L[lang];
  ws.mergeCells(1, 1, 1, cols);
  ws.getCell(1, 1).value = t.title;
  ws.getCell(1, 1).font = { size: 16, bold: true, color: { argb: NAVY } };
  ws.getRow(1).height = 26;
  ws.mergeCells(2, 1, 2, cols);
  ws.getCell(2, 1).value = `${t.company}: ${companyLabel}   ·   ${t.dept}: ${deptLabel}   ·   ${t.period}: ${f.from} → ${f.to}`;
  ws.getCell(2, 1).font = { color: { argb: 'FF475569' } };
}
function styleHeaderRow(row: ExcelJS.Row) {
  row.height = 30;
  row.eachCell((c) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TEAL } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    c.border = { bottom: { style: 'thin', color: { argb: NAVY } } };
  });
}

async function buildWorkbook(f: Filters, lang: Lang, type: 'summary' | 'detail' | 'full') {
  const t = L[lang];
  const loc = (en: string, vi: string | null) => (lang === 'vi' && vi ? vi : en);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MEGA Payment';
  wb.created = new Date();
  const comps = await query<any>('SELECT code FROM companies WHERE id = ANY($1) ORDER BY code', [f.companyIds]);
  const companyLabel = f.multi ? `${t.all} (${comps.map((c) => c.code).join(', ')})` : comps[0]?.code ?? '';
  let deptLabel = t.all;
  if (f.dept) { const d = await query<any>('SELECT name, name_vi FROM departments WHERE code=$1 AND company_id = ANY($2) LIMIT 1', [f.dept, f.companyIds]); if (d[0]) deptLabel = loc(d[0].name, d[0].name_vi); }

  if (type !== 'detail') {
    const rows = await summaryRows(f);
    const ws = wb.addWorksheet(t.summary, { views: [{ state: 'frozen', ySplit: 4 }] });
    const heads = [t.h.company, t.h.department, t.h.category, t.h.budget, t.h.actual, t.h.pending, t.h.total, t.h.variance, t.h.util];
    sheetHeader(ws, lang, f, companyLabel, deptLabel, heads.length);
    ws.addRow([]);
    heads.forEach((h, i) => { ws.getCell(4, i + 1).value = h; });
    styleHeaderRow(ws.getRow(4));
    rows.forEach((r, i) => {
      const row = ws.addRow([r.company_code, loc(r.department_name, r.department_name_vi), loc(r.category_name, r.category_name_vi), Number(r.budget), Number(r.actual), Number(r.pending), null, null, null]);
      const n = i + 5;
      row.getCell(7).value = { formula: `E${n}+F${n}`, result: Number(r.actual) + Number(r.pending) };
      row.getCell(8).value = { formula: `D${n}-G${n}`, result: Number(r.budget) - Number(r.actual) - Number(r.pending) };
      row.getCell(9).value = { formula: `IF(D${n}=0,"",G${n}/D${n})`, result: Number(r.budget) ? (Number(r.actual) + Number(r.pending)) / Number(r.budget) : '' };
    });
    const last = rows.length + 4;
    const tot = ws.addRow(['', '', lang === 'vi' ? 'TỔNG CỘNG' : 'TOTAL']);
    for (const col of ['D', 'E', 'F', 'G', 'H']) tot.getCell(col).value = { formula: `SUM(${col}5:${col}${Math.max(last, 5)})`, result: 0 };
    tot.getCell('I').value = { formula: `IF(D${last + 1}=0,"",G${last + 1}/D${last + 1})`, result: '' };
    tot.eachCell({ includeEmpty: true }, (c) => { c.font = { bold: true }; c.border = { top: { style: 'medium', color: { argb: NAVY } } }; });
    ['D', 'E', 'F', 'G', 'H'].forEach((col) => { ws.getColumn(col).numFmt = '#,##0;[Red](#,##0)'; ws.getColumn(col).width = 20; });
    ws.getColumn('I').numFmt = '0.0%'; ws.getColumn('I').width = 14;
    ws.getColumn('A').width = 12; ws.getColumn('B').width = 24; ws.getColumn('C').width = 30;
    ws.autoFilter = { from: 'A4', to: `I${Math.max(last, 4)}` };
    ws.addConditionalFormatting({ ref: `I5:I${Math.max(last, 5)}`, rules: [{ type: 'cellIs', operator: 'greaterThan', formulae: [1], priority: 1, style: { font: { bold: true, color: { argb: 'FFB91C1C' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } } } }] });
  }

  if (type !== 'summary') {
    const rows = await detailRows(f);
    const ws = wb.addWorksheet(t.requests, { views: [{ state: 'frozen', ySplit: 4, xSplit: 1 }] });
    const heads = [t.h.code, t.h.company, t.h.department, t.h.requester, t.h.titleCol, t.h.payee, t.h.categories, t.h.amount, t.h.status, t.h.over, t.h.round, t.h.submitted, t.h.approved, t.h.paid, t.h.toApprove, t.h.toPay, t.h.voucher, t.h.accountant];
    sheetHeader(ws, lang, f, companyLabel, deptLabel, heads.length);
    heads.forEach((h, i) => { ws.getCell(4, i + 1).value = h; });
    styleHeaderRow(ws.getRow(4));
    const d = (s: any) => (s ? new Date(s) : null);
    for (const r of rows) {
      ws.addRow([r.code, r.company_code, loc(r.department_name ?? '', r.department_name_vi), r.requester_name.replace(/\s*\(.*\)/, ''), r.title, r.payee_name, loc(r.categories ?? '', r.categories_vi),
        Number(r.total_amount), t.status[r.status] ?? r.status, r.over_budget ? t.yes : t.no, r.round, d(r.submitted_at), d(r.approved_at), d(r.paid_at),
        r.hours_to_approve === null ? null : Math.round(Number(r.hours_to_approve) * 10) / 10, r.hours_to_pay === null ? null : Math.round(Number(r.hours_to_pay) * 10) / 10, r.voucher_no, r.accountant_name?.replace(/\s*\(.*\)/, '') ?? null]);
    }
    const widths = [18, 9, 20, 22, 38, 30, 28, 18, 16, 12, 9, 17, 17, 17, 12, 12, 16, 22];
    widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.getColumn(8).numFmt = '#,##0';
    [12, 13, 14].forEach((c) => { ws.getColumn(c).numFmt = 'dd/mm/yyyy hh:mm'; });
    ws.autoFilter = { from: 'A4', to: { row: Math.max(rows.length + 4, 4), column: heads.length } };
  }
  return wb;
}

function toCsv(rows: any[][]) {
  return '﻿' + rows.map((r) => r.map((v) => { const s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');
}

export async function analyticsRoutes(app: FastifyInstance) {
  app.get('/api/dashboard', { preHandler: requireAuth }, async (req) => loadDashboard(parseFilters(req.me!, req.query)));

  app.get('/api/reports/options', { preHandler: requireAuth }, async (req) => {
    const ids = reportableCompanies(req.me!);
    if (!ids.length) throw new HttpError(403, 'Not authorised to view this report');
    return {
      companies: await query('SELECT id, code, name, name_vi FROM companies WHERE id = ANY($1) AND active ORDER BY id', [ids]),
      departments: await query('SELECT code, min(name) AS name, min(name_vi) AS name_vi FROM departments WHERE company_id = ANY($1) AND active GROUP BY code ORDER BY min(name)', [ids]),
    };
  });

  app.get('/api/reports/summary', { preHandler: requireAuth }, async (req) => {
    const f = parseFilters(req.me!, req.query);
    return { filters: f, rows: await summaryRows(f) };
  });

  app.get('/api/reports/detail', { preHandler: requireAuth }, async (req) => {
    const f = parseFilters(req.me!, req.query);
    const all = await detailRows(f, 200);
    return { filters: f, rows: all };
  });

  app.get('/api/reports/export', { preHandler: requireAuth }, async (req, reply) => {
    const f = parseFilters(req.me!, req.query);
    const q = z.object({ type: z.enum(['summary', 'detail', 'full']).default('full'), format: z.enum(['xlsx', 'csv']).default('xlsx'), lang: z.string().optional() }).parse(req.query);
    const lang = langOf(q.lang ?? req.headers['x-lang'] ?? 'en');
    const stamp = new Date().toISOString().slice(0, 10);
    const base = `mega-payment-${q.type}-${f.from}_${f.to}${f.dept ? '-' + f.dept : ''}-${stamp}`;
    await query(`INSERT INTO audit_logs (user_id, action, entity, detail, ip) VALUES ($1,'report_export','report',$2,$3)`, [req.me!.id, JSON.stringify({ ...q, f }), req.ip]);
    if (q.format === 'csv') {
      const t = L[lang];
      if (q.type === 'summary') {
        const rows = await summaryRows(f);
        const csv = toCsv([[t.h.company, t.h.department, t.h.category, t.h.budget, t.h.actual, t.h.pending, t.h.total, t.h.variance], ...rows.map((r) => [r.company_code, lang === 'vi' && r.department_name_vi ? r.department_name_vi : r.department_name, lang === 'vi' && r.category_name_vi ? r.category_name_vi : r.category_name, r.budget, r.actual, r.pending, Number(r.actual) + Number(r.pending), Number(r.budget) - Number(r.actual) - Number(r.pending)])]);
        return reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="${base}.csv"`).send(csv);
      }
      const rows = await detailRows(f);
      const csv = toCsv([[t.h.code, t.h.company, t.h.department, t.h.requester, t.h.titleCol, t.h.payee, t.h.amount, t.h.status, t.h.over, t.h.submitted, t.h.approved, t.h.paid, t.h.toApprove, t.h.toPay], ...rows.map((r) => [r.code, r.company_code, lang === 'vi' && r.department_name_vi ? r.department_name_vi : r.department_name, r.requester_name, r.title, r.payee_name, r.total_amount, t.status[r.status] ?? r.status, r.over_budget ? t.yes : t.no, r.submitted_at, r.approved_at, r.paid_at, r.hours_to_approve, r.hours_to_pay])]);
      return reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="${base}.csv"`).send(csv);
    }
    const wb = await buildWorkbook(f, lang, q.type);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return reply.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition', `attachment; filename="${base}.xlsx"`).send(buf);
  });
}

void pool;
