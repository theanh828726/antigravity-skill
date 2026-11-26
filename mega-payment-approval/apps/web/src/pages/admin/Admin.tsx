import { useMemo, useState } from 'react';
import { Pencil, Plus, ShieldOff, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { ROLE_LABEL, type Role } from '../../lib/auth';
import { useFetch } from '../../lib/format';
import { Button, Card, Empty, ErrorBox, Field, Input, Modal, PageHeader, Select, Spinner, Textarea, cx, useToast } from '../../components/ui';

type Row = Record<string, any>;
const ROLES = Object.keys(ROLE_LABEL) as Role[];

const TABS = [
  { key: 'users', label: 'Người dùng' },
  { key: 'companies', label: 'Công ty / Chi nhánh' },
  { key: 'departments', label: 'Phòng ban' },
  { key: 'positions', label: 'Chức danh' },
  { key: 'categories', label: 'Hạng mục chi phí' },
  { key: 'templates', label: 'Biểu mẫu' },
] as const;
type Tab = (typeof TABS)[number]['key'];

export default function Admin() {
  const [tab, setTab] = useState<Tab>('users');
  return (
    <div className="fade-up">
      <PageHeader title="Cấu hình hệ thống" desc="Thêm, bớt, chỉnh sửa danh mục dùng cho toàn bộ quy trình" />
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card ring-1 ring-slate-900/5" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={cx('whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition', tab === t.key ? 'bg-mega text-white shadow' : 'text-slate-600 hover:bg-slate-100')}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'users' ? <Users /> : tab === 'templates' ? <Templates /> : <Simple key={tab} entity={tab} />}
    </div>
  );
}

/* ---------- Bảng danh mục đơn giản ---------- */
const SIMPLE: Record<string, { title: string; fields: { key: string; label: string; type?: 'text' | 'number' | 'company'; required?: boolean }[]; cols: string[] }> = {
  companies: { title: 'Công ty', cols: ['code', 'name', 'address'], fields: [{ key: 'code', label: 'Mã (viết tắt)', required: true }, { key: 'name', label: 'Tên công ty / chi nhánh', required: true }, { key: 'address', label: 'Địa chỉ' }] },
  departments: { title: 'Phòng ban', cols: ['company', 'code', 'name'], fields: [{ key: 'company_id', label: 'Công ty', type: 'company', required: true }, { key: 'code', label: 'Mã', required: true }, { key: 'name', label: 'Tên phòng ban', required: true }] },
  positions: { title: 'Chức danh', cols: ['code', 'name', 'level'], fields: [{ key: 'code', label: 'Mã', required: true }, { key: 'name', label: 'Tên chức danh', required: true }, { key: 'level', label: 'Cấp bậc (số lớn = cao hơn)', type: 'number', required: true }] },
  categories: { title: 'Hạng mục', cols: ['company', 'code', 'name'], fields: [{ key: 'company_id', label: 'Áp dụng cho', type: 'company' }, { key: 'code', label: 'Mã', required: true }, { key: 'name', label: 'Tên hạng mục', required: true }] },
};
const COL_LABEL: Record<string, string> = { code: 'Mã', name: 'Tên', address: 'Địa chỉ', level: 'Cấp bậc', company: 'Công ty' };

function Simple({ entity }: { entity: string }) {
  const cfg = SIMPLE[entity];
  const toast = useToast();
  const list = useFetch<Row[]>(`/api/admin/${entity}`);
  const companies = useFetch<Row[]>('/api/admin/companies');
  const [edit, setEdit] = useState<Row | null>(null);
  const [form, setForm] = useState<Row>({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const cname = (id: number | null) => (id ? companies.data?.find((c) => c.id === id)?.code ?? id : 'Tất cả');

  const open = (row: Row | null) => { setErr(''); setEdit(row ?? {}); setForm(row ? { ...row } : { active: true }); };
  async function save() {
    setBusy(true); setErr('');
    try {
      const body = { ...form };
      for (const f of cfg.fields) if (f.type === 'number' || f.type === 'company') body[f.key] = form[f.key] === '' || form[f.key] == null ? null : Number(form[f.key]);
      if (edit?.id) await api.put(`/api/admin/${entity}/${edit.id}`, body); else await api.post(`/api/admin/${entity}`, body);
      toast('ok', 'Đã lưu'); setEdit(null); list.reload(); if (entity === 'companies') companies.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function toggle(row: Row) { try { await api.put(`/api/admin/${entity}/${row.id}`, { active: !row.active }); list.reload(); } catch (e: any) { toast('err', e.message); } }

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 p-4">
        <p className="text-sm text-slate-500">{list.data?.length ?? 0} mục</p>
        <Button onClick={() => open(null)} icon={<Plus className="size-4" />}>Thêm {cfg.title.toLowerCase()}</Button>
      </div>
      {list.loading ? <Spinner /> : !list.data?.length ? <Empty icon={<Plus className="size-6" />} title="Chưa có dữ liệu" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
              {cfg.cols.map((c) => <th key={c} className="px-5 py-3 font-semibold">{COL_LABEL[c]}</th>)}<th className="px-3 py-3 font-semibold">Trạng thái</th><th className="px-5 py-3" />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.data.map((r) => (
                <tr key={r.id} className={cx('hover:bg-brand-50/40', !r.active && 'opacity-55')}>
                  {cfg.cols.map((c) => <td key={c} className="px-5 py-3">{c === 'company' ? cname(r.company_id) : r[c] ?? '—'}</td>)}
                  <td className="px-3 py-3"><button onClick={() => toggle(r)} className={cx('rounded-full px-2.5 py-1 text-xs font-semibold', r.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{r.active ? 'Đang dùng' : 'Tạm ngưng'}</button></td>
                  <td className="px-5 py-3 text-right"><button onClick={() => open(r)} aria-label="Sửa" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={`${edit?.id ? 'Sửa' : 'Thêm'} ${cfg.title.toLowerCase()}`}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Huỷ</Button><Button loading={busy} onClick={save}>Lưu</Button></>}>
        <div className="space-y-4">
          {cfg.fields.map((f) => (
            <Field key={f.key} label={f.label} required={f.required}>
              {f.type === 'company' ? (
                <Select value={form[f.key] ?? ''} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}>
                  <option value="">{entity === 'categories' ? 'Dùng chung mọi công ty' : '— Chọn công ty —'}</option>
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

/* ---------- Người dùng ---------- */
function Users() {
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
      toast('ok', 'Đã lưu người dùng'); setEdit(null); users.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function resetPin() {
    if (!edit?.id || !confirm('Đặt lại PIN của người dùng này? Họ sẽ phải tạo PIN mới.')) return;
    try { await api.post(`/api/admin/users/${edit.id}/reset-pin`); toast('ok', 'Đã đặt lại PIN'); users.reload(); } catch (e: any) { toast('err', e.message); }
  }

  const deptsOfHome = depts.data?.filter((d) => !f.homeCompanyId || d.company_id === Number(f.homeCompanyId)) ?? [];

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên hoặc email…" className="max-w-xs" aria-label="Tìm người dùng" />
        <Button onClick={() => open(null)} icon={<Plus className="size-4" />}>Thêm người dùng</Button>
      </div>
      {users.loading ? <Spinner /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="px-5 py-3 font-semibold">Người dùng</th><th className="px-3 py-3 font-semibold">Chức danh</th><th className="px-3 py-3 font-semibold">Vai trò</th><th className="px-3 py-3 font-semibold">PIN</th><th className="px-5 py-3" />
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((u) => (
                <tr key={u.id} className={cx('hover:bg-brand-50/40', !u.active && 'opacity-55')}>
                  <td className="px-5 py-3"><p className="font-semibold">{u.full_name}{u.is_admin && <span className="ml-2 rounded bg-navy-700 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">Admin</span>}</p><p className="text-xs text-slate-500">{u.email}</p></td>
                  <td className="px-3 py-3 text-slate-600">{u.position_name ?? '—'}<span className="block text-xs text-slate-400">{u.department_name}</span></td>
                  <td className="px-3 py-3"><div className="flex max-w-xs flex-wrap gap-1">
                    {[...new Set<string>((u.roles as any[]).map((r) => r.role))].map((r) => <span key={r} className="rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-medium text-brand-700">{ROLE_LABEL[r as Role]}</span>)}
                  </div></td>
                  <td className="px-3 py-3">{u.has_pin ? <span className="text-xs text-emerald-600">Đã đặt</span> : <span className="text-xs text-slate-400">Chưa</span>}</td>
                  <td className="px-5 py-3 text-right"><button onClick={() => open(u)} aria-label="Sửa" className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil className="size-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa người dùng' : 'Thêm người dùng'}
        footer={<>
          {edit?.id && <Button variant="danger" className="mr-auto" onClick={resetPin} icon={<ShieldOff className="size-4" />}>Đặt lại PIN</Button>}
          <Button variant="secondary" onClick={() => setEdit(null)}>Huỷ</Button><Button loading={busy} onClick={save}>Lưu</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Họ tên" required><Input value={f.fullName ?? ''} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
          <Field label="Email" required><Input type="email" value={f.email ?? ''} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label={edit?.id ? 'Đặt lại mật khẩu (bỏ trống nếu giữ nguyên)' : 'Mật khẩu ban đầu'} required={!edit?.id} hint="Người dùng sẽ được yêu cầu đổi sau khi đăng nhập"><Input type="text" value={f.password ?? ''} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="off" /></Field>
          <Field label="Chức danh">
            <Select value={f.positionId ?? ''} onChange={(e) => setF({ ...f, positionId: e.target.value })}><option value="">— Chưa chọn —</option>{positions.data?.filter((p) => p.active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
          </Field>
          <Field label="Công ty chính">
            <Select value={f.homeCompanyId ?? ''} onChange={(e) => setF({ ...f, homeCompanyId: e.target.value, departmentId: '' })}><option value="">— Chưa chọn —</option>{companies.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
          <Field label="Phòng ban">
            <Select value={f.departmentId ?? ''} onChange={(e) => setF({ ...f, departmentId: e.target.value })}><option value="">— Chưa chọn —</option>{deptsOfHome.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
          </Field>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.isAdmin} onChange={(e) => setF({ ...f, isAdmin: e.target.checked })} className="size-4 accent-brand-600" /> Quản trị viên (toàn quyền cấu hình)</label>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-brand-600" /> Đang hoạt động</label>
        </div>
        <p className="mb-2 mt-6 text-[13px] font-semibold text-slate-700">Vai trò theo công ty</p>
        <div className="overflow-x-auto rounded-xl ring-1 ring-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2 text-left font-semibold">Công ty</th>{ROLES.map((r) => <th key={r} className="px-2 py-2 text-center font-semibold">{ROLE_LABEL[r]}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {companies.data?.filter((c) => c.active).map((c) => (
                <tr key={c.id}><td className="px-3 py-2 font-medium">{c.code}</td>
                  {ROLES.map((r) => <td key={r} className="px-2 py-2 text-center"><input type="checkbox" aria-label={`${c.code} ${ROLE_LABEL[r]}`} checked={roles.has(`${c.id}:${r}`)} onChange={() => toggleRole(`${c.id}:${r}`)} className="size-4 accent-brand-600" /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {err && <div className="mt-4"><ErrorBox message={err} /></div>}
      </Modal>
    </Card>
  );
}

/* ---------- Biểu mẫu ---------- */
const FIELD_TYPES = [['text', 'Văn bản'], ['textarea', 'Văn bản dài'], ['number', 'Số'], ['date', 'Ngày'], ['select', 'Danh sách chọn'], ['checkbox', 'Hộp kiểm']];
function Templates() {
  const toast = useToast();
  const list = useFetch<Row[]>('/api/admin/templates');
  const [edit, setEdit] = useState<Row | null>(null);
  const [f, setF] = useState<Row>({});
  const [fields, setFields] = useState<Row[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (t: Row | null) => { setErr(''); setEdit(t ?? {}); setF(t ? { code: t.code, name: t.name, description: t.description ?? '', require_attachment: t.require_attachment, active: t.active } : { code: '', name: '', description: '', require_attachment: false, active: true }); setFields(t?.fields ?? []); };
  const setField = (i: number, p: Row) => setFields((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));
  async function save() {
    setBusy(true); setErr('');
    const clean = fields.map((x, i) => ({ key: x.key || `field_${i + 1}`, label: x.label, type: x.type || 'text', required: !!x.required, ...(x.type === 'select' ? { options: String(x.optionsText ?? (x.options ?? []).join(', ')).split(',').map((s) => s.trim()).filter(Boolean) } : {}) }));
    if (clean.some((x) => !x.label)) { setBusy(false); return setErr('Mỗi trường cần có tên hiển thị'); }
    try {
      const body = { ...f, fields: clean };
      if (edit?.id) await api.put(`/api/admin/templates/${edit.id}`, body); else await api.post('/api/admin/templates', body);
      toast('ok', 'Đã lưu biểu mẫu'); setEdit(null); list.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-slate-100 p-4">
        <p className="text-sm text-slate-500">Biểu mẫu quyết định các trường thông tin người đề nghị phải nhập</p>
        <Button onClick={() => open(null)} icon={<Plus className="size-4" />}>Thêm biểu mẫu</Button>
      </div>
      {list.loading ? <Spinner /> : (
        <ul className="divide-y divide-slate-100">
          {list.data?.map((t) => (
            <li key={t.id} className={cx('flex items-center gap-4 px-5 py-4', !t.active && 'opacity-55')}>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{t.name} <span className="ml-1.5 font-mono text-xs font-normal text-slate-400">{t.code}</span></p>
                <p className="truncate text-sm text-slate-500">{t.description}</p>
                <p className="mt-1 text-xs text-slate-500">{t.fields.length} trường{t.require_attachment ? ' · bắt buộc chứng từ' : ''}</p>
              </div>
              <button onClick={() => open(t)} aria-label="Sửa" className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil className="size-4" /></button>
            </li>
          ))}
        </ul>
      )}
      <Modal wide open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Sửa biểu mẫu' : 'Thêm biểu mẫu'}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>Huỷ</Button><Button loading={busy} onClick={save}>Lưu</Button></>}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Mã biểu mẫu" required><Input value={f.code ?? ''} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
          <Field label="Tên biểu mẫu" required><Input value={f.name ?? ''} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Mô tả" className="sm:col-span-2"><Textarea value={f.description ?? ''} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.require_attachment} onChange={(e) => setF({ ...f, require_attachment: e.target.checked })} className="size-4 accent-brand-600" /> Bắt buộc đính kèm chứng từ</label>
          <label className="flex items-center gap-2.5 text-sm"><input type="checkbox" checked={!!f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} className="size-4 accent-brand-600" /> Đang sử dụng</label>
        </div>
        <div className="mb-2 mt-6 flex items-center justify-between">
          <p className="text-[13px] font-semibold text-slate-700">Các trường thông tin</p>
          <Button variant="secondary" className="!h-8 !px-3" onClick={() => setFields((l) => [...l, { key: '', label: '', type: 'text', required: false }])} icon={<Plus className="size-3.5" />}>Thêm trường</Button>
        </div>
        <div className="space-y-2.5">
          {!fields.length && <p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-500">Chưa có trường nào. Biểu mẫu chỉ gồm thông tin chung.</p>}
          {fields.map((x, i) => (
            <div key={i} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[1.4fr_1fr_auto_auto] sm:items-center">
              <Input aria-label="Tên hiển thị" value={x.label ?? ''} onChange={(e) => setField(i, { label: e.target.value, key: x.key || e.target.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') })} placeholder="Tên hiển thị" />
              <Select aria-label="Kiểu dữ liệu" value={x.type ?? 'text'} onChange={(e) => setField(i, { type: e.target.value })}>{FIELD_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
              <label className="flex items-center gap-1.5 text-xs"><input type="checkbox" checked={!!x.required} onChange={(e) => setField(i, { required: e.target.checked })} className="size-4 accent-brand-600" /> Bắt buộc</label>
              <button onClick={() => setFields((l) => l.filter((_, k) => k !== i))} aria-label="Xoá trường" className="grid size-9 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
              {x.type === 'select' && <Input className="sm:col-span-4" aria-label="Các lựa chọn" placeholder="Các lựa chọn, ngăn cách bằng dấu phẩy" value={x.optionsText ?? (x.options ?? []).join(', ')} onChange={(e) => setField(i, { optionsText: e.target.value })} />}
            </div>
          ))}
        </div>
        {err && <div className="mt-4"><ErrorBox message={err} /></div>}
      </Modal>
    </Card>
  );
}
