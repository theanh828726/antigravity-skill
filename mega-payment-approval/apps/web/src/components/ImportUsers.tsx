import { useRef, useState } from 'react';
import { CheckCircle2, Download, FileUp, TriangleAlert } from 'lucide-react';
import { api } from '../lib/api';
import { useT } from '../lib/i18n';
import { Button, ErrorBox, Modal, useToast, cx } from './ui';

const HEADERS = ['email', 'full_name', 'position', 'company', 'department', 'roles', 'lang', 'password'];
const ALIAS: Record<string, string> = {
  email: 'email', 'e-mail': 'email', fullname: 'fullName', full_name: 'fullName', name: 'fullName', 'họ tên': 'fullName',
  position: 'positionCode', job_title: 'positionCode', positioncode: 'positionCode', company: 'companyCode', companycode: 'companyCode',
  department: 'departmentCode', departmentcode: 'departmentCode', roles: 'roles', role: 'roles', lang: 'lang', language: 'lang', password: 'password',
};

/** Minimal RFC-4180 parser: quotes, escaped quotes, comma or semicolon delimiter */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const first = src.split(/\r?\n/)[0] ?? '';
  const delim = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const csvEscape = (v: string) => (/[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
function download(name: string, lines: string[][]) {
  const blob = new Blob(['﻿' + lines.map((r) => r.map(csvEscape).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export default function ImportUsers({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState('');

  const reset = () => { setRows([]); setPreview(null); setResult(null); setErr(''); setFileName(''); if (fileRef.current) fileRef.current.value = ''; };
  const close = () => { reset(); onClose(); };

  const errText = (e: { code: string; value?: string }) => {
    const m: Record<string, string> = {
      email_invalid: 'Invalid email', email_exists: 'Email already exists', email_duplicate: 'Duplicate email in the file', name_missing: 'Full name is missing',
      position_unknown: 'Unknown job title code', company_unknown: 'Unknown company code', department_unknown: 'Unknown department code',
      department_needs_company: 'Department needs a company', role_unknown: 'Unknown role', roles_need_company: 'Roles need a company', lang_invalid: 'Language must be en or vi', password_short: 'Password is shorter than 8 characters',
    };
    return `${t(m[e.code] ?? e.code)}${e.value ? `: ${e.value}` : ''}`;
  };

  async function onFile(f: File | undefined) {
    if (!f) return;
    reset(); setFileName(f.name); setBusy(true);
    try {
      const grid = parseCsv(await f.text());
      if (grid.length < 2) throw new Error(t('The file has no data rows'));
      const head = grid[0].map((h) => ALIAS[h.trim().toLowerCase().replace(/\s+/g, '_')] ?? ALIAS[h.trim().toLowerCase()] ?? '');
      if (!head.includes('email')) throw new Error(t('The file needs an “email” column'));
      const data = grid.slice(1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] ?? '').trim()]).filter(([k]) => k)));
      if (data.length > 1000) throw new Error(t('At most 1000 rows per import'));
      setRows(data as any);
      setPreview(await api.post('/api/admin/users/import', { dryRun: true, rows: data }));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  async function run() {
    setBusy(true); setErr('');
    try {
      const r = await api.post('/api/admin/users/import', { dryRun: false, rows });
      setResult(r); onDone();
      toast('ok', t('{n} users created', { n: r.created.length }));
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <Modal wide open={open} onClose={close} title={t('Import users from CSV')}
      footer={result ? <Button onClick={close}>{t('Done')}</Button> : <>
        <Button variant="secondary" onClick={close}>{t('Cancel')}</Button>
        <Button loading={busy} disabled={!preview || !preview.valid} onClick={run}>{t('Import {n} valid users', { n: preview?.valid ?? 0 })}</Button></>}>
      {!result ? (
        <div className="space-y-4">
          <div className="rounded-xl bg-brand-50 p-4 text-sm text-slate-700 ring-1 ring-brand-100">
            <p className="font-semibold text-navy-800">{t('How it works')}</p>
            <ol className="mt-1.5 list-inside list-decimal space-y-0.5 text-[13px]">
              <li>{t('Download the template and fill one user per row (Excel: save as CSV).')}</li>
              <li>{t('Upload it. Every row is checked first; nothing is created yet.')}</li>
              <li>{t('Fix errors in the file, or import only the valid rows. Temporary passwords are generated for you to download.')}</li>
            </ol>
            <p className="mt-2 text-xs text-slate-500">{t('Roles: requester, approver, branch_director, accountant, chief_accountant, finance_director, ceo (separate with “;”). Company code ALL gives the roles in every company.')}</p>
            <Button variant="secondary" className="mt-3 !h-8 !px-3 !text-xs" icon={<Download className="size-3.5" />}
              onClick={() => download('mega-users-template.csv', [HEADERS, ['nguyen.van.a@company.vn', 'Nguyễn Văn A', 'NV', 'HCM', 'KD', 'requester', 'vi', ''], ['tran.thi.b@company.vn', 'Trần Thị B', 'TP', 'HCM', 'KD', 'approver', 'en', '']])}>{t('Download template')}</Button>
          </div>

          <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          <button type="button" onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-200 py-7 text-sm text-slate-500 transition hover:border-brand-300 hover:bg-brand-50/50">
            <FileUp className="size-5 text-brand-500" /> {fileName || t('Choose a CSV file')}
          </button>
          {err && <ErrorBox message={err} />}

          {preview && (
            <div>
              <p className="mb-2 flex flex-wrap items-center gap-3 text-sm">
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700"><CheckCircle2 className="size-4" />{t('{n} valid', { n: preview.valid })}</span>
                {preview.total - preview.valid > 0 && <span className="inline-flex items-center gap-1 font-semibold text-red-700"><TriangleAlert className="size-4" />{t('{n} with errors', { n: preview.total - preview.valid })}</span>}
              </p>
              <div className="max-h-72 overflow-auto rounded-xl ring-1 ring-slate-200">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-3 py-2 font-semibold">{t('Line')}</th><th className="px-3 py-2 font-semibold">{t('Email')}</th><th className="px-3 py-2 font-semibold">{t('Check')}</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.map((r: any) => (
                      <tr key={r.line} className={cx(!r.ok && 'bg-red-50/50')}>
                        <td className="px-3 py-1.5 tabular text-slate-500">{r.line}</td>
                        <td className="px-3 py-1.5"><span className="font-medium">{r.email || '—'}</span><span className="block text-xs text-slate-500">{r.fullName}</span></td>
                        <td className="px-3 py-1.5">{r.ok ? <span className="text-emerald-700">✓ {t('OK')}</span> : <ul className="text-xs text-red-700">{r.errors.map((e: any, i: number) => <li key={i}>• {errText(e)}</li>)}</ul>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200">
            <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="size-5" />{t('{n} users created', { n: result.created.length })}</p>
            <p className="mt-1 text-[13px]">{t('Temporary passwords are shown only once. Download them now and send each person their own. Users must change the password at first sign-in.')}</p>
          </div>
          <Button icon={<Download className="size-4" />} onClick={() => download('mega-users-credentials.csv', [['email', 'full_name', 'temporary_password'], ...result.created.map((c: any) => [c.email, c.fullName, c.password])])}>{t('Download credentials (CSV)')}</Button>
          {result.skipped.length > 0 && <p className="text-sm text-amber-800">{t('{n} rows were skipped because of errors.', { n: result.skipped.length })}</p>}
        </div>
      )}
    </Modal>
  );
}
