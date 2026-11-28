import { useMemo, useState } from 'react';
import { ArrowRight, BellRing, Eye, FileUp, Mail, Pencil, Play, Plus, Send, ShieldOff, Trash2, Zap } from 'lucide-react';
import { api } from '../../lib/api';
import { ROLE_LABEL, type Role } from '../../lib/auth';
import { useLoc, useT } from '../../lib/i18n';
import { APPROVER_LABEL, fmtDateTime, useFetch } from '../../lib/format';
import ImportUsers from '../../components/ImportUsers';
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, cx, useToast } from '../../components/ui';

type Row = Record<string, any>;
const ROLES = Object.keys(ROLE_LABEL) as Role[];

const TABS = [
  { key: 'users', label: 'Users' },
  { key: 'companies', label: 'Companies / Branches' },
  { key: 'departments', label: 'Departments' },
  { key: 'positions', label: 'Job titles' },
  { key: 'chains', label: 'Approval chains' },
  { key: 'categories', label: 'Expense categories' },
  { key: 'templates', label: 'Forms' },
  { key: 'emails', label: 'Email templates' },
  { key: 'emaillog', label: 'Email log' },
  { key: 'reminders', label: 'Reminders & quick approve' },
] as const;
type Tab = (typeof TABS)[number]['key'];

export default function Admin() {
  const t = useT();
  const [tab, setTab] = useState<Tab>('users');
  return (
    <div className="fade-up">
      <PageHeader title={t('System settings')} desc={t('Add, remove and edit the catalogs that drive the whole approval process')} />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card ring-1 ring-slate-900/5" role="tablist">
        {TABS.map((x) => (
          <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
            className={cx('whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition', tab === x.key ? 'bg-mega text-white shadow' : 'text-slate-600 hover:bg-slate-100')}>
            {t(x.label)}
          </button>
        ))}
      </div>
      {tab === 'users' ? <Users /> : tab === 'templates' ? <Templates /> : tab === 'chains' ? <Chains /> : tab === 'emails' ? <EmailTemplates /> : tab === 'emaillog' ? <EmailLog /> : tab === 'reminders' ? <Reminders /> : <Simple key={tab} entity={tab} />}
    </div>
  );
}

/* ---------- Simple catalogs (bilingual names) ---------- */
type FieldCfg = { key: string; label: string; type?: 'text' | 'number' | 'company'; required?: boolean };
const SIMPLE: Record<string, { title: string; fields: FieldCfg[]; cols: string[] }> = {
  companies: { title: 'Company', cols: ['code', 'name', 'name_vi', 'address'], fields: [{ key: 'code', label: 'Code (short)', required: true }, { key: 'name', label: 'Name (English)', required: true }, { key: 'name_vi', label: 'Name (Vietnamese)' }, { key: 'address', label: 'Address' }] },
  departments: { title: 'Department', cols: ['company', 'code', 'name', 'name_vi'], fields: [{ key: 'company_id', label: 'Company', type: 'company', required: true }, { key: 'code', label: 'Code', required: true }, { key: 'name', label: 'Name (English)', required: true }, { key: 'name_vi', label: 'Name (Vietnamese)' }] },
  positions: { title: 'Job title', cols: ['code', 'name', 'name_vi', 'level'], fields: [{ key: 'code', label: 'Code', required: true }, { key: 'name', label: 'Name (English)', required: true }, { key: 'name_vi', label: 'Name (Vietnamese)' }, { key: 'level', label: 'Level (higher = more senior)', type: 'number', required: true }] },
  categories: { title: 'Category', cols: ['company', 'code', 'name', 'name_vi'], fields: [{ key: 'company_id', label: 'Applies to', type: 'company' }, { key: 'code', label: 'Code', required: true }, { key: 'name', label: 'Name (English)', required: true }, { key: 'name_vi', label: 'Name (Vietnamese)' }] },
};
const COL_LABEL: Record<string, string> = { code: 'Code', name: 'Name (English)', name_vi: 'Name (Vietnamese)', address: 'Address', level: 'Level', company: 'Company' };

function Simple({ entity }: { entity: string }) {
  const cfg = SIMPLE[entity];
  const t = useT();
  const toast = useToast();
  const list = useFetch<Row[]>(`/api/admin/${entity}`);
  const companies = useFetch<Row[]>('/api/admin/companies');
  const [edit, setEdit] = useState<Row | null>(null);
  const [form, setForm] = useState<Row>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const cname = (id: number | null) => (id ? companies.data?.find((c) => c.id === id)?.code ?? id : t('All'));

  const open = (row: Row | null) => { setErr(''); setEdit(row ?? {}); setForm(row ? { ...row } : { active: true }); };
  async function save() {
    setBusy(true); setErr('');
    try {
      const body = { ...form };
      for (const f of cfg.fields) if (f.type === 'number' || f.type === 'company') body[f.key] = form[f.key] === '' || form[f.key] == null ? null : Number(form[f.key]);
      if (edit?.id) await api.put(`/api/admin/${entity}/${edit.id}`, body); else await api.post(`/api/admin/${entity}`, body);
      toast('ok', t('Saved')); setEdit(null); list.reload(); if (entity === 'companies') companies.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function toggle(row: Row) { try { await api.put(`/api/admin/${entity}/${row.id}`, { active: !row.active }); list.reload(); } catch (e: any) { toast('err', e.message); } }

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 p-4">
        <p className="text-sm text-slate-500">{t('{n} items', { n: list.data?.length ?? 0 })}</p>
        <Button onClick={() => open(null)} icon={<Plus className="size-4" />}>{t('Add')} {t(cfg.title).toLowerCase()}</Button>
      </div>
      {list.loading ? <Spinner /> : !list.data?.length ? <Empty icon={<Plus className="size-6" />} title={t('No data yet')} /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
              {cfg.cols.map((c) => <th key={c} className="px-5 py-3 font-semibold">{t(COL_LABEL[c])}</th>)}<th className="px-3 py-3 font-semibold">{t('Status')}</th><th className="px-5 py-3" />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((r) => (
                <tr key={r.id} className={cx('hover:bg-brand-50/40', !r.active && 'opacity-55')}>
                  {cfg.cols.map((c) => <td key={c} className="px-5 py-3">{c === 'company' ? cname(r.company_id) : r[c] ?? '—'}</td>)}
                  <td className="px-3 py-3"><button onClick={() => toggle(r)} className={cx('rounded-full px-2.5 py-1 text-xs font-semibold', r.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{r.active ? t('In use') : t('Inactive')}</button></td>
                  <td className="px-5 py-3 text-right"><button onClick={() => open(r)} aria-label={t('Edit')} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`${edit?.id ? t('Edit') : t('Add')} ${t(cfg.title).toLowerCase()}`}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{t('Cancel')}</Button><Button loading={busy} onClick={save}>{t('Save')}</Button></>}>
        <div className="space-y-4">
          {cfg.fields.map((f) => (
            <Field key={f.key} label={t(f.label)} required={f.required}>
              {f.type === 'company' ? (
                <Select value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                  <option value="">{entity === 'categories' ? t('Shared by all companies') : t('— Select a company —')}</option>
                  {companies.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              ) : <Input type={f.type === 'number' ? 'number' : 'text'} value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />}
            </Field>
          ))}
          {err && <ErrorBox message={err} />}
        </div>
      </Modal>
    </Card>
  );
}

/* ---------- Approval chains by job title ---------- */
function Chains() {
  const t = useT();
  const loc = useLoc();
  const toast = useToast();
  const { data, loading, reload } = useFetch<{ types: { value: string }[]; positions: Row[] }>('/api/admin/chains');
  const [draft, setDraft] = useState<Record<number, string[]>>({});
  const [busy, setBusy] = useState<number | null>(null);

  const stepsOf = (p: Row) => draft[p.id] ?? p.steps;
  const setStep = (p: Row, i: number, v: string) => {
    const s = [...stepsOf(p)];
    while (s.length < 3) s.push('');
    s[i] = v;
    setDraft({ ...draft, [p.id]: s });
  };
  async function save(p: Row) {
    const steps = stepsOf(p).filter(Boolean);
    setBusy(p.id);
    try { await api.put(`/api/admin/chains/${p.id}`, { steps }); toast('ok', t('Approval chain saved')); const { [p.id]: _, ...rest } = draft; setDraft(rest); reload(); }
    catch (e: any) { toast('err', e.message); } finally { setBusy(null); }
  }

  return (
    <Card>
      <div className="border-b border-slate-100 p-4">
        <p className="text-sm text-slate-600">{t('The approval chain is chosen from the job title of the person who submits the request (up to 3 steps). Changes apply to requests submitted from now on.')}</p>
      </div>
      {loading ? <Spinner /> : (
        <ul className="divide-y divide-slate-100">
          {data?.positions.map((p) => {
            const steps = stepsOf(p).filter(Boolean);
            const dirty = !!draft[p.id];
            return (
              <li key={p.id} className="grid gap-4 px-5 py-4 lg:grid-cols-[200px_1fr_auto] lg:items-center">
                <div><p className="font-semibold">{loc(p)}</p><p className="text-xs text-slate-500">{p.code} · {t('level')} {p.level}</p></div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <Select key={i} aria-label={`${loc(p)} – ${t('Step')} ${i + 1}`} value={stepsOf(p)[i] ?? ''} onChange={(e) => setStep(p, i, e.target.value)}>
                      <option value="">{t('Step {n}: none', { n: i + 1 })}</option>
                      {data.types.map((x) => <option key={x.value} value={x.value}>{t('Step {n}', { n: i + 1 })}: {t(APPROVER_LABEL[x.value])}</option>)}
                    </Select>
                  ))}
                  <p className="flex flex-wrap items-center gap-1 text-xs text-slate-500 sm:col-span-3">
                    {steps.length ? steps.map((s, i) => <span key={i} className="inline-flex items-center gap-1">{i > 0 && <ArrowRight className="size-3" />}<span className="rounded bg-brand-50 px-1.5 py-0.5 font-medium text-brand-700">{t(APPROVER_LABEL[s])}</span></span>) : <span className="text-amber-700">{t('No chain: users with this job title cannot submit requests')}</span>}
                  </p>
                </div>
                <Button variant={dirty ? 'primary' : 'secondary'} disabled={!dirty} loading={busy === p.id} onClick={() => save(p)}>{t('Save')}</Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

/* ---------- Users ---------- */
function Users() {
  const t = useT();
  const loc = useLoc();
  const toast = useToast();
  const users = useFetch<Row[]>('/api/admin/users');
  const companies = useFetch<Row[]>('/api/admin/companies');
  const positions = useFetch<Row[]>('/api/admin/positions');
  const depts = useFetch<Row[]>('/api/admin/departments');
  const [edit, setEdit] = useState<Row | null>(null);
  const [f, setF] = useState<Row>({});
  const [roles, setRoles] = useState<Set<string>>(new Set());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [imp, setImp] = useState(false);

  const rows = useMemo(() => (users.data ?? []).filter((u) => !q || `${u.full_name} ${u.email}`.toLowerCase().includes(q.toLowerCase())), [users.data, q]);

  const open = (u: Row | null) => {
    setErr(''); setEdit(u ?? {});
    setF(u ? { email: u.email, fullName: u.full_name, positionId: u.position_id ?? '', departmentId: u.department_id ?? '', homeCompanyId: u.home_company_id ?? '', isAdmin: u.is_admin, active: u.active, password: '' }
      : { email: '', fullName: '', positionId: '', departmentId: '', homeCompanyId: '', isAdmin: false, active: true, password: '' });
    setRoles(new Set((u?.roles ?? []).map((r: any) => `${r.companyId}:${r.role}`)));
  };
  const toggleRole = (k: string) => setRoles((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  async function save() {
    setBusy(true); setErr('');
    const n = (v: any) => (v === '' || v == null ? null : Number(v));
    const body = {
      email: f.email, fullName: f.fullName, positionId: n(f.positionId), departmentId: n(f.departmentId), homeCompanyId: n(f.homeCompanyId),
      isAdmin: !!f.isAdmin, active: !!f.active, password: f.password || undefined,
      roles: [...roles].map((k) => { const [c, r] = k.split(':'); return { companyId: Number(c), role: r }; }),
    };
    try {
      if (edit?.id) await api.put(`/api/admin/users/${edit.id}`, body); else await api.post('/api/admin/users', body);
      toast('ok', t('User saved')); setEdit(null); users.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function resetPin() {
    if (!edit?.id || !confirm(t('Reset this user’s PIN? They will have to create a new one.'))) return;
    try { await api.post(`/api/admin/users/${edit.id}/reset-pin`, {}); toast('ok', t('PIN reset')); users.reload(); } catch (e: any) { toast('err', e.message); }
  }
  const deptsOfHome = depts.data?.filter((d) => !f.homeCompanyId || d.company_id === Number(f.homeCompanyId)) ?? [];

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search by name or email…')} className="max-w-xs" aria-label={t('Search users')} />
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setImp(true)} icon={<FileUp className="size-4" />}>{t('Import CSV')}</Button>
          <Button onClick={() => open(null)} icon={<Plus className="size-4" />}>{t('Add user')}</Button>
        </div>
      </div>
      <ImportUsers open={imp} onClose={() => setImp(false)} onDone={users.reload} />
      {users.loading ? <Spinner /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="px-5 py-3 font-semibold">{t('User')}</th><th className="px-3 py-3 font-semibold">{t('Job title')}</th><th className="px-3 py-3 font-semibold">{t('Roles')}</th><th className="px-3 py-3 font-semibold">PIN</th><th className="px-5 py-3" />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((u) => (
                <tr key={u.id} className={cx('hover:bg-brand-50/40', !u.active && 'opacity-55')}>
                  <td className="px-5 py-3"><p className="font-semibold">{u.full_name}{u.is_admin && <span className="ml-2 rounded bg-navy-700 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Admin</span>}</p><p className="text-xs text-slate-500">{u.email} · <span className="uppercase">{u.lang}</span></p></td>
                  <td className="px-3 py-3 text-slate-600">{u.position_name ? loc({ name: u.position_name, name_vi: u.position_name_vi }) : '—'}<span className="block text-xs text-slate-400">{u.department_name ? loc({ name: u.department_name, name_vi: u.department_name_vi }) : ''}</span></td>
                  <td className="px-3 py-3"><div className="flex max-w-xs flex-wrap gap-1">
                    {[...new Set<string>((u.roles as any[]).map((r) => r.role))].map((r) => <span key={r} className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700">{t(ROLE_LABEL[r as Role])}</span>)}
                  </div></td>
                  <td className="px-3 py-3">{u.has_pin ? <span className="text-xs text-emerald-600">{t('Set')}</span> : <span className="text-xs text-slate-400">{t('Not set')}</span>}</td>
                  <td className="px-5 py-3 text-right"><button onClick={() => open(u)} aria-label={t('Edit')} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t('Edit user') : t('Add user')}
        footer={<>
          {edit?.id && <Button variant="danger" className="mr-auto" onClick={resetPin} icon={<ShieldOff className="size-4" />}>{t('Reset PIN')}</Button>}
          <Button variant="secondary" onClick={() => setEdit(null)}>{t('Cancel')}</Button><Button loading={busy} onClick={save}>{t('Save')}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Full name')} required><Input value={f.fullName ?? ''} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
          <Field label={t('Email')} required><Input type="email" value={f.email ?? ''} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label={edit?.id ? t('Reset password (leave blank to keep)') : t('Initial password')} required={!edit?.id} hint={t('The user will be asked to change it after signing in')}><Input value={f.password ?? ''} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="off" /></Field>
          <Field label={t('Job title')} hint={t('Determines the approval chain for requests this person submits')}>
            <Select value={f.positionId ?? ''} onChange={(e) => setF({ ...f, positionId: e.target.value })}><option value="">{t('— None —')}</option>{positions.data?.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{loc(p)}</option>)}</Select>
          </Field>
          <Field label={t('Home company')}>
            <Select value={f.homeCompanyId ?? ''} onChange={(e) => setF({ ...f, homeCompanyId: e.target.value, departmentId: '' })}><option value="">{t('— None —')}</option>{companies.data?.map((c) => <option key={c.id} value={c.id}>{loc(c)}</option>)}</Select>
          </Field>
          <Field label={t('Department')}>
            <Select value={f.departmentId ?? ''} onChange={(e) => setF({ ...f, departmentId: e.target.value })}><option value="">{t('— None —')}</option>{deptsOfHome.map((d) => <option key={d.id} value={d.id}>{loc(d)}</option>)}</Select>
          </Field>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.isAdmin} onChange={(e) => setF({ ...f, isAdmin: e.target.checked })} className="size-4 accent-brand-600" /> {t('Administrator (full configuration access)')}</label>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-brand-600" /> {t('Active')}</label>
        </div>
        <p className="mb-2 mt-6 text-[13px] font-semibold text-slate-700">{t('Roles per company')}</p>
        <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 text-left font-semibold">{t('Company')}</th>{ROLES.map((r) => <th key={r} className="px-2 py-2 text-center font-semibold">{t(ROLE_LABEL[r])}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {companies.data?.filter((c) => c.active).map((c) => (
                <tr key={c.id}><td className="px-3 py-2 font-medium">{c.code}</td>
                  {ROLES.map((r) => <td key={r} className="px-2 py-2 text-center"><input type="checkbox" aria-label={`${c.code} ${t(ROLE_LABEL[r])}`} checked={roles.has(`${c.id}:${r}`)} onChange={() => toggleRole(`${c.id}:${r}`)} className="size-4 accent-brand-600" /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">{t('“Department head” approves requests of staff in the same department. Branch director, Chief accountant, Finance director and CEO are matched by role.')}</p>
        {err && <div className="mt-4"><ErrorBox message={err} /></div>}
      </Modal>
    </Card>
  );
}

/* ---------- Form templates (bilingual fields) ---------- */
const FIELD_TYPES = [['text', 'Text'], ['textarea', 'Long text'], ['number', 'Number'], ['date', 'Date'], ['select', 'Dropdown'], ['checkbox', 'Checkbox']];
const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function Templates() {
  const t = useT();
  const loc = useLoc();
  const toast = useToast();
  const list = useFetch<Row[]>('/api/admin/templates');
  const [edit, setEdit] = useState<Row | null>(null);
  const [f, setF] = useState<Row>({});
  const [fields, setFields] = useState<Row[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (x: Row | null) => {
    setErr(''); setEdit(x ?? {});
    setF(x ? { code: x.code, name: x.name, name_vi: x.name_vi ?? '', description: x.description ?? '', description_vi: x.description_vi ?? '', require_attachment: x.require_attachment, active: x.active }
      : { code: '', name: '', name_vi: '', description: '', description_vi: '', require_attachment: false, active: true });
    setFields((x?.fields ?? []).map((y: Row) => ({ ...y, optionsText: (y.options ?? []).join(', '), optionsViText: (y.options_vi ?? []).join(', ') })));
  };
  const setField = (i: number, p: Row) => setFields((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const list2 = (s: string) => String(s ?? '').split(',').map((v) => v.trim()).filter(Boolean);

  async function save() {
    setBusy(true); setErr('');
    const clean = fields.map((x, i) => ({
      key: x.key || slug(x.label) || `field_${i + 1}`, label: x.label, label_vi: x.label_vi || undefined, type: x.type || 'text', required: !!x.required,
      ...(x.type === 'select' ? { options: list2(x.optionsText), options_vi: list2(x.optionsViText).length ? list2(x.optionsViText) : undefined } : {}),
    }));
    if (clean.some((x) => !x.label)) { setBusy(false); return setErr(t('Every field needs an English label')); }
    try {
      const body = { ...f, fields: clean };
      if (edit?.id) await api.put(`/api/admin/templates/${edit.id}`, body); else await api.post('/api/admin/templates', body);
      toast('ok', t('Form saved')); setEdit(null); list.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 p-4">
        <p className="text-sm text-slate-500">{t('A form defines which extra fields the requester must fill in')}</p>
        <Button onClick={() => open(null)} icon={<Plus className="size-4" />}>{t('Add form')}</Button>
      </div>
      {list.loading ? <Spinner /> : (
        <ul className="divide-y divide-slate-100">
          {list.data?.map((x) => (
            <li key={x.id} className={cx('flex items-center gap-4 px-5 py-4', !x.active && 'opacity-55')}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{loc(x)} <span className="ml-1.5 font-mono text-xs font-normal text-slate-400">{x.code}</span></p>
                <p className="truncate text-sm text-slate-500">{loc(x, 'description')}</p>
                <p className="mt-1 text-xs text-slate-500">{t('{n} fields', { n: x.fields.length })}{x.require_attachment ? ` · ${t('documents required')}` : ''}</p>
              </div>
              <button onClick={() => open(x)} aria-label={t('Edit')} className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t('Edit form') : t('Add form')}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{t('Cancel')}</Button><Button loading={busy} onClick={save}>{t('Save')}</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Form code')} required><Input value={f.code ?? ''} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <span />
          <Field label={t('Name (English)')} required><Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label={t('Name (Vietnamese)')}><Input value={f.name_vi ?? ''} onChange={(e) => setF({ ...f, name_vi: e.target.value })} /></Field>
          <Field label={t('Description (English)')}><Textarea value={f.description ?? ''} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <Field label={t('Description (Vietnamese)')}><Textarea value={f.description_vi ?? ''} onChange={(e) => setF({ ...f, description_vi: e.target.value })} /></Field>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.require_attachment} onChange={(e) => setF({ ...f, require_attachment: e.target.checked })} className="size-4 accent-brand-600" /> {t('Supporting documents required')}</label>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-brand-600" /> {t('In use')}</label>
        </div>
        <div className="mb-2 mt-6 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-slate-700">{t('Fields')}</p>
          <Button variant="secondary" className="!h-8 !px-3" onClick={() => setFields((l) => [...l, { key: '', label: '', label_vi: '', type: 'text', required: false }])} icon={<Plus className="size-3.5" />}>{t('Add field')}</Button>
        </div>
        <div className="space-y-2.5">
          {!fields.length && <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">{t('No fields yet. The form only has the general information.')}</p>}
          {fields.map((x, i) => (
            <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1fr_1fr_.8fr_auto_auto] sm:items-center">
              <Input aria-label={t('Label (English)')} value={x.label ?? ''} onChange={(e) => setField(i, { label: e.target.value, key: x.key || slug(e.target.value) })} placeholder={t('Label (English)')} />
              <Input aria-label={t('Label (Vietnamese)')} value={x.label_vi ?? ''} onChange={(e) => setField(i, { label_vi: e.target.value })} placeholder={t('Label (Vietnamese)')} />
              <Select aria-label={t('Field type')} value={x.type ?? 'text'} onChange={(e) => setField(i, { type: e.target.value })}>{FIELD_TYPES.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}</Select>
              <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={!!x.required} onChange={(e) => setField(i, { required: e.target.checked })} className="size-4 accent-brand-600" /> {t('Required')}</label>
              <button onClick={() => setFields((l) => l.filter((_, k) => k !== i))} aria-label={t('Remove field')} className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
              {x.type === 'select' && (
                <div className="grid gap-2 sm:col-span-5 sm:grid-cols-2">
                  <Input aria-label={t('Options (English)')} placeholder={t('Options (English), comma separated')} value={x.optionsText ?? ''} onChange={(e) => setField(i, { optionsText: e.target.value })} />
                  <Input aria-label={t('Options (Vietnamese)')} placeholder={t('Options (Vietnamese), same order')} value={x.optionsViText ?? ''} onChange={(e) => setField(i, { optionsViText: e.target.value })} />
                </div>
              )}
            </div>
          ))}
        </div>
        {err && <div className="mt-4"><ErrorBox message={err} /></div>}
      </Modal>
    </Card>
  );
}

/* ---------- Email templates ---------- */
function EmailTemplates() {
  const t = useT();
  const toast = useToast();
  const { data, loading, reload } = useFetch<{ items: Row[]; variables: string[] }>('/api/admin/email-templates');
  const [edit, setEdit] = useState<Row | null>(null);
  const [lang, setLang] = useState<'en' | 'vi'>('en');
  const [f, setF] = useState<Row>({});
  const [preview, setPreview] = useState<Row | null>(null);
  const [busy, setBusy] = useState<'save' | 'test' | 'preview' | null>(null);
  const [err, setErr] = useState('');

  const open = (x: Row) => { setEdit(x); setF({ subject_en: x.subject_en, body_en: x.body_en, subject_vi: x.subject_vi, body_vi: x.body_vi }); setLang('en'); setPreview(null); setErr(''); };
  const subj = `subject_${lang}`; const body = `body_${lang}`;

  async function save() {
    setBusy('save'); setErr('');
    try { await api.put(`/api/admin/email-templates/${edit!.code}`, f); toast('ok', t('Email template saved')); setEdit(null); reload(); }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  }
  async function doPreview() {
    setBusy('preview');
    try { setPreview(await api.post('/api/admin/email-templates/preview', { subject: f[subj], body: f[body] })); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  }
  async function sendTest() {
    setBusy('test');
    try {
      await api.put(`/api/admin/email-templates/${edit!.code}`, f);
      const r = await api.post(`/api/admin/email-templates/${edit!.code}/test`, {});
      toast('ok', r.smtpConfigured ? t('Test email sent to you') : t('SMTP is not configured: the test email was only recorded in the email log'));
    } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  }

  return (
    <Card>
      <div className="border-b border-slate-100 p-4"><p className="text-sm text-slate-600">{t('Emails are sent in each recipient’s language. Use {{variables}} to insert request details.')}</p></div>
      {loading ? <Spinner /> : (
        <ul className="divide-y divide-slate-100">
          {data?.items.map((x) => (
            <li key={x.code} className="flex items-center gap-4 px-5 py-4">
              <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600"><Mail className="size-5" /></span>
              <div className="min-w-0 flex-1"><p className="font-semibold">{t(x.name)}</p><p className="truncate text-xs text-slate-500">EN: {x.subject_en}</p><p className="truncate text-xs text-slate-500">VI: {x.subject_vi}</p></div>
              <Button variant="secondary" onClick={() => open(x)} icon={<Pencil className="size-4" />}>{t('Edit')}</Button>
            </li>
          ))}
        </ul>
      )}
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit ? t(edit.name) : ''}
        footer={<>
          <Button variant="secondary" className="mr-auto" loading={busy === 'test'} onClick={sendTest} icon={<Send className="size-4" />}>{t('Send me a test')}</Button>
          <Button variant="secondary" onClick={() => setEdit(null)}>{t('Cancel')}</Button><Button loading={busy === 'save'} onClick={save}>{t('Save')}</Button></>}>
        <div className="mb-4 inline-flex rounded-lg bg-slate-100 p-0.5 text-sm font-semibold" role="tablist">
          {(['en', 'vi'] as const).map((l) => <button key={l} role="tab" aria-selected={lang === l} onClick={() => { setLang(l); setPreview(null); }} className={cx('rounded-md px-4 py-1.5', lang === l ? 'bg-white text-navy-800 shadow' : 'text-slate-500')}>{l === 'en' ? 'English' : 'Tiếng Việt'}</button>)}
        </div>
        <div className="space-y-4">
          <Field label={t('Subject')}><Input value={f[subj] ?? ''} onChange={(e) => setF({ ...f, [subj]: e.target.value })} /></Field>
          <Field label={t('Body')}><Textarea className="min-h-56 font-mono text-[13px]" value={f[body] ?? ''} onChange={(e) => setF({ ...f, [body]: e.target.value })} /></Field>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-slate-500">{t('Variables')}:</span>
            {data?.variables.map((v) => <button key={v} type="button" onClick={() => setF({ ...f, [body]: `${f[body] ?? ''}{{${v}}}` })} className="rounded-md bg-brand-50 px-2 py-0.5 font-mono text-brand-700 hover:bg-brand-100">{`{{${v}}}`}</button>)}
          </div>
          <Button variant="secondary" loading={busy === 'preview'} onClick={doPreview} icon={<Eye className="size-4" />}>{t('Preview')}</Button>
          {preview && (
            <div className="overflow-hidden rounded-xl ring-1 ring-slate-200">
              <p className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm"><span className="text-slate-500">{t('Subject')}: </span><b>{preview.subject}</b></p>
              <iframe title={t('Preview')} srcDoc={preview.html} className="h-80 w-full bg-white" sandbox="" />
            </div>
          )}
          {err && <ErrorBox message={err} />}
        </div>
      </Modal>
    </Card>
  );
}

/* ---------- Email log ---------- */
const MAIL_TONE: Record<string, string> = { sent: 'bg-emerald-50 text-emerald-700', queued: 'bg-amber-50 text-amber-700', failed: 'bg-red-50 text-red-700', logged: 'bg-slate-100 text-slate-600' };
function EmailLog() {
  const t = useT();
  const { data, loading } = useFetch<{ items: Row[]; smtpConfigured: boolean }>('/api/admin/email-logs?limit=100');
  const [view, setView] = useState<Row | null>(null);
  return (
    <Card>
      {data && !data.smtpConfigured && (
        <div className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-900">{t('SMTP is not configured yet. Emails are only recorded here (status “logged”). Set the SMTP_* variables in the API environment to start sending.')}</div>
      )}
      {loading ? <Spinner /> : !data?.items.length ? <Empty icon={<Mail className="size-6" />} title={t('No emails yet')} /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="px-5 py-3 font-semibold">{t('Time')}</th><th className="px-3 py-3 font-semibold">{t('To')}</th><th className="px-3 py-3 font-semibold">{t('Subject')}</th><th className="px-3 py-3 font-semibold">{t('Language')}</th><th className="px-3 py-3 font-semibold">{t('Status')}</th><th className="px-5 py-3" />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((m) => (
                <tr key={m.id} className="hover:bg-brand-50/30">
                  <td className="whitespace-nowrap px-5 py-3 text-slate-500">{fmtDateTime(m.created_at)}</td>
                  <td className="px-3 py-3">{m.to_email}</td>
                  <td className="max-w-sm truncate px-3 py-3">{m.subject}</td>
                  <td className="px-3 py-3 uppercase text-slate-500">{m.lang}</td>
                  <td className="px-3 py-3"><span className={cx('rounded-full px-2.5 py-1 text-xs font-semibold', MAIL_TONE[m.status])}>{t(m.status)}</span>{m.error && <span className="ml-2 text-xs text-red-600">{m.error}</span>}</td>
                  <td className="px-5 py-3 text-right"><button onClick={() => setView(m)} aria-label={t('View')} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Eye className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal wide open={!!view} onClose={() => setView(null)} title={view?.subject ?? ''}>
        <p className="mb-3 text-xs text-slate-500">{t('To')}: {view?.to_email} · {view && fmtDateTime(view.created_at)}</p>
        <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 font-sans text-sm leading-relaxed">{view?.body}</pre>
      </Modal>
    </Card>
  );
}

/* ---------- Overdue reminders + quick approve ---------- */
function Reminders() {
  const t = useT();
  const toast = useToast();
  const { data, loading, reload } = useFetch<Row>('/api/admin/settings');
  const [sla, setSla] = useState<Row | null>(null);
  const [quick, setQuick] = useState<Row | null>(null);
  const [busy, setBusy] = useState<'save' | 'run' | null>(null);
  const [err, setErr] = useState('');
  const [ran, setRan] = useState<Row | null>(null);
  if (data && !sla) { setSla({ ...data.sla }); setQuick({ ...data.quick }); }
  if (loading || !sla || !quick) return <Spinner />;

  const num = (k: string, label: string, hint: string, min = 1, max = 720) => (
    <Field label={t(label)} hint={t(hint)}>
      <Input type="number" min={min} max={max} value={sla[k]} onChange={(e) => setSla({ ...sla, [k]: Number(e.target.value) })} />
    </Field>
  );
  async function save() {
    setBusy('save'); setErr('');
    try { await api.put('/api/admin/settings', { sla, quick }); toast('ok', t('Settings saved')); reload(); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  }
  async function run() {
    setBusy('run'); setErr('');
    try { setRan(await api.post('/api/admin/sla/run', {})); } catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  }

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid size-9 place-items-center rounded-xl bg-brand-50 text-brand-600"><Mail className="size-[18px]" /></span>
          <div><h3 className="text-[15px] font-semibold">{t('Email delivery')}</h3><p className="text-[13px] text-slate-500">{data!.smtpConfigured ? t('SMTP is configured: emails are sent.') : t('SMTP is not configured: emails are only recorded in the Email log.')}</p></div>
        </div>
        {data!.mailRedirectTo && <p className="bg-amber-50 px-5 py-3 text-sm text-amber-900">{t('Trial mode: every email is delivered to {email} (the subject shows the intended recipient). Clear MAIL_REDIRECT_TO to send to real users.', { email: data!.mailRedirectTo })}</p>}
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-amber-50 text-amber-700"><BellRing className="size-[18px]" /></span>
            <div><h3 className="text-[15px] font-semibold">{t('Overdue reminders')}</h3><p className="text-[13px] text-slate-500">{t('Approvers and accountants are reminded automatically; badly overdue requests are escalated to the next level.')}</p></div>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!sla.enabled} onChange={(e) => setSla({ ...sla, enabled: e.target.checked })} className="size-4 accent-brand-600" /> {t('Enabled')}</label>
        </div>
        <div className={cx('grid gap-4 p-5 sm:grid-cols-2', !sla.enabled && 'opacity-50')}>
          {num('approvalHours', 'Remind approvers after (hours)', 'How long a request may wait at one approval step')}
          {num('repeatHours', 'Repeat every (hours)', 'Minimum time between two reminders for the same item')}
          {num('escalateHours', 'Escalate to the next level after (hours)', 'Department head → Branch director → Finance director → CEO', 1, 2160)}
          {num('accountingHours', 'Remind accounting after (hours)', 'Approved requests that are still not paid')}
          <Field label={t('Send only between (local hour)')} hint={t('Business time zone. Nothing is sent outside this window.')}>
            <div className="flex items-center gap-2"><Input type="number" min={0} max={23} value={sla.sendFrom} onChange={(e) => setSla({ ...sla, sendFrom: Number(e.target.value) })} /><span className="text-slate-400">→</span><Input type="number" min={1} max={24} value={sla.sendTo} onChange={(e) => setSla({ ...sla, sendTo: Number(e.target.value) })} /></div>
          </Field>
          <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm"><input type="checkbox" checked={!!sla.sundays} onChange={(e) => setSla({ ...sla, sundays: e.target.checked })} className="size-4 accent-brand-600" /> {t('Also send on Sundays')}</label>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-5 py-3">
          <Button variant="secondary" loading={busy === 'run'} onClick={run} icon={<Play className="size-4" />}>{t('Run now')}</Button>
          <span className="text-xs text-slate-500">{t('Checks everything overdue right now, ignoring the sending window. Results appear in the Email log.')}</span>
          {ran && <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-800">{t('{r} reminders · {e} escalations · {a} accounting reminders sent', { r: ran.reminders, e: ran.escalations, a: ran.accounting })}</span>}
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Zap className="size-[18px]" /></span>
            <div><h3 className="text-[15px] font-semibold">{t('Quick approve from email')}</h3><p className="text-[13px] text-slate-500">{t('Emails to approvers carry a one-time link. The approver opens it, sees the request and decides with their PIN, no sign-in needed.')}</p></div>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!quick.enabled} onChange={(e) => setQuick({ ...quick, enabled: e.target.checked })} className="size-4 accent-brand-600" /> {t('Enabled')}</label>
        </div>
        <div className={cx('grid gap-4 p-5 sm:grid-cols-2', !quick.enabled && 'opacity-50')}>
          <Field label={t('Link validity (hours)')} hint={t('The link also stops working once the step has been decided by any route.')}>
            <Input type="number" min={1} max={336} value={quick.validHours} onChange={(e) => setQuick({ ...quick, validHours: Number(e.target.value) })} />
          </Field>
          <p className="self-end rounded-xl bg-slate-50 p-3 text-xs text-slate-600">{t('Safe by design: the link identifies the approver and the exact step, works once, expires, and every decision still needs the approver’s PIN (5 wrong tries lock it).')}</p>
        </div>
      </Card>

      {err && <ErrorBox message={err} />}
      <div className="flex justify-end"><Button loading={busy === 'save'} onClick={save}>{t('Save settings')}</Button></div>
    </div>
  );
}
