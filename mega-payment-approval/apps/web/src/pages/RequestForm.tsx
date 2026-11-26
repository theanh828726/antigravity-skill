import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, FileUp, Paperclip, Plus, Save, Send, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { fmtMoney, fmtSize, toDateInput, useFetch } from '../lib/format';
import { Button, Card, CardHeader, ErrorBox, Field, Input, MoneyInput, PageHeader, Select, Spinner, Textarea, useToast } from '../components/ui';

interface Line { categoryId: number | null; description: string; amount: number; vatRate: number }
interface TemplateField { key: string; label: string; type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox'; required?: boolean; options?: string[] }
interface Meta {
  departments: { id: number; name: string }[];
  categories: { id: number; name: string }[];
  templates: { id: number; name: string; description: string; fields: TemplateField[]; require_attachment: boolean }[];
  accountants: { id: number; full_name: string }[];
}

const emptyLine = (): Line => ({ categoryId: null, description: '', amount: 0, vatRate: 0 });

export default function RequestForm() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const nav = useNavigate();
  const toast = useToast();
  const { me, companyId: ctxCompany, company } = useAuth();

  const existing = useFetch<any>(editId ? `/api/requests/${editId}` : null);
  const companyId = editId ? existing.data?.company_id ?? null : ctxCompany;
  const meta = useFetch<Meta>(companyId ? `/api/meta?companyId=${companyId}` : null);

  const [templateId, setTemplateId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [departmentId, setDepartmentId] = useState<number | null>(me?.department?.id ?? null);
  const [dueDate, setDueDate] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [payeeBank, setPayeeBank] = useState('');
  const [payeeAccount, setPayeeAccount] = useState('');
  const [description, setDescription] = useState('');
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [accountantId, setAccountantId] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[]>([emptyLine()]);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [savedId, setSavedId] = useState<number | null>(editId);
  const [busy, setBusy] = useState<'save' | 'submit' | 'upload' | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const hydrated = useRef(false);

  // Nạp dữ liệu khi sửa
  useEffect(() => {
    const r = existing.data;
    if (!r || hydrated.current) return;
    hydrated.current = true;
    setTemplateId(r.template_id);
    setTitle(r.title);
    setDepartmentId(r.department_id);
    setDueDate(toDateInput(r.due_date));
    setPayeeName(r.payee_name ?? '');
    setPayeeBank(r.payee_bank ?? '');
    setPayeeAccount(r.payee_account ?? '');
    setDescription(r.description ?? '');
    setFormData(r.form_data ?? {});
    setAccountantId(r.accountant_preferred ? r.accountant_id : null);
    setLines(r.lines.length ? r.lines.map((l: any) => ({ categoryId: l.category_id, description: l.description, amount: l.amount, vatRate: Number(l.vat_rate) })) : [emptyLine()]);
    setAttachments(r.attachments);
  }, [existing.data]);

  const tpl = meta.data?.templates.find((t) => t.id === templateId) ?? null;
  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.amount, 0), [lines]);
  const total = useMemo(() => lines.reduce((s, l) => s + Math.round(l.amount * (1 + l.vatRate / 100)), 0), [lines]);

  const lastNote = useMemo(() => {
    const ev = [...(existing.data?.events ?? [])].reverse().find((e: any) => e.action === 'returned' || e.action === 'rejected');
    return ev ?? null;
  }, [existing.data]);

  const patchLine = (i: number, p: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));

  const payload = () => ({
    companyId, templateId, departmentId, title, payeeName, payeeBank, payeeAccount, description,
    dueDate: dueDate || null, formData, accountantId,
    lines: lines.filter((l) => l.description.trim() || l.amount > 0).map((l) => ({ ...l, description: l.description.trim() || '(chưa có diễn giải)' })),
  });

  /** Lưu nháp (tạo mới hoặc cập nhật). Trả về id */
  async function persist(): Promise<number> {
    if (!title.trim()) throw new Error('Nhập tiêu đề đề nghị');
    const res = savedId ? await api.put(`/api/requests/${savedId}`, payload()) : await api.post('/api/requests', payload());
    setSavedId(res.id);
    return res.id;
  }

  async function saveDraft() {
    setError('');
    setBusy('save');
    try {
      const rid = await persist();
      toast('ok', 'Đã lưu nháp');
      if (!editId) nav(`/requests/${rid}/edit`, { replace: true });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    setError('');
    setBusy('submit');
    try {
      const rid = await persist();
      const res = await api.post(`/api/requests/${rid}/submit`, {});
      toast('ok', `Đã gửi duyệt · ${res.code}`);
      nav(`/requests/${rid}`, { replace: true });
    } catch (e: any) {
      setError(e.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(null);
    }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    setBusy('upload');
    try {
      const rid = savedId ?? (await persist());
      if (!editId && !savedId) nav(`/requests/${rid}/edit`, { replace: true });
      for (const f of Array.from(files)) {
        const a = await api.upload(`/api/requests/${rid}/attachments`, f);
        setAttachments((l) => [...l, a]);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeAttachment(aid: number) {
    try {
      await api.del(`/api/attachments/${aid}`);
      setAttachments((l) => l.filter((a) => a.id !== aid));
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (editId && existing.loading) return <Spinner />;
  if (editId && existing.error) return <ErrorBox message={existing.error} />;
  if (editId && existing.data && !['draft', 'returned', 'rejected'].includes(existing.data.status)) {
    return <ErrorBox message="Phiếu đang trong quy trình duyệt, không thể chỉnh sửa." />;
  }

  const resubmit = existing.data && ['returned', 'rejected'].includes(existing.data.status);

  return (
    <div className="fade-up pb-28">
      <PageHeader
        title={resubmit ? 'Chỉnh sửa & gửi lại' : editId ? 'Chỉnh sửa đề nghị' : 'Tạo đề nghị thanh toán'}
        desc={`${company?.name ?? ''}${existing.data?.code ? ' · ' + existing.data.code : ''}`}
      />

      {resubmit && lastNote && (
        <div className="mb-5 flex gap-3 rounded-2xl bg-orange-50 p-4 ring-1 ring-orange-200">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-orange-600" />
          <div className="text-sm">
            <p className="font-semibold text-orange-900">
              {lastNote.action === 'rejected' ? 'Phiếu bị từ chối' : 'Phiếu bị trả lại'} bởi {lastNote.actor_name}
            </p>
            <p className="mt-0.5 text-orange-800">{lastNote.note || 'Không có ghi chú.'}</p>
            <p className="mt-1 text-xs text-orange-700">Chỉnh sửa theo yêu cầu rồi gửi lại, toàn bộ lịch sử xử lý vẫn được lưu để đối chiếu.</p>
          </div>
        </div>
      )}
      {error && <div className="mb-5"><ErrorBox message={error} /></div>}

      <div className="space-y-5">
        <Card>
          <CardHeader title="Thông tin chung" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Loại thanh toán (biểu mẫu)" required>
              <Select value={templateId ?? ''} onChange={(e) => { setTemplateId(e.target.value ? Number(e.target.value) : null); setFormData({}); }}>
                <option value="">— Chọn biểu mẫu —</option>
                {meta.data?.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
            </Field>
            <Field label="Phòng ban">
              <Select value={departmentId ?? ''} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">— Chọn phòng ban —</option>
                {meta.data?.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
            <Field label="Tiêu đề đề nghị" required className="sm:col-span-2">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="VD: Thanh toán tiền thuê kho tháng 12" maxLength={300} />
            </Field>
            <Field label="Hạn thanh toán">
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </Field>
            {tpl?.description && <p className="self-end rounded-xl bg-brand-50 px-3.5 py-2.5 text-xs text-brand-800 ring-1 ring-brand-100">{tpl.description}</p>}
            <Field label="Ghi chú / diễn giải thêm" className="sm:col-span-2">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Thông tin bổ sung cho người duyệt (không bắt buộc)" />
            </Field>
          </div>
        </Card>

        {tpl && tpl.fields.length > 0 && (
          <Card>
            <CardHeader title={tpl.name} desc="Thông tin theo biểu mẫu đã chọn" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              {tpl.fields.map((f) => {
                const v = formData[f.key] ?? (f.type === 'checkbox' ? false : '');
                const set = (x: any) => setFormData((d) => ({ ...d, [f.key]: x }));
                return (
                  <Field key={f.key} label={f.label} required={f.required} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                    {f.type === 'textarea' ? <Textarea value={v} onChange={(e) => set(e.target.value)} />
                      : f.type === 'select' ? (
                        <Select value={v} onChange={(e) => set(e.target.value)}>
                          <option value="">— Chọn —</option>
                          {f.options?.map((o) => <option key={o}>{o}</option>)}
                        </Select>
                      ) : f.type === 'checkbox' ? (
                        <input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} className="size-5 rounded accent-brand-600" />
                      ) : <Input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} value={v} onChange={(e) => set(e.target.value)} />}
                  </Field>
                );
              })}
            </div>
          </Card>
        )}

        <Card>
          <CardHeader title="Đơn vị thụ hưởng" desc="Người / tổ chức nhận thanh toán" />
          <div className="grid gap-4 p-5 sm:grid-cols-3">
            <Field label="Tên đơn vị / người nhận" required className="sm:col-span-3"><Input value={payeeName} onChange={(e) => setPayeeName(e.target.value)} /></Field>
            <Field label="Ngân hàng" className="sm:col-span-2"><Input value={payeeBank} onChange={(e) => setPayeeBank(e.target.value)} placeholder="VD: Vietcombank - CN Tân Bình" /></Field>
            <Field label="Số tài khoản"><Input value={payeeAccount} onChange={(e) => setPayeeAccount(e.target.value)} inputMode="numeric" /></Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Chi tiết khoản chi" desc="Mỗi dòng gắn với một hạng mục chi phí để theo dõi ngân sách"
            action={<Button variant="secondary" onClick={() => setLines((l) => [...l, emptyLine()])} icon={<Plus className="size-4" />}>Thêm dòng</Button>} />
          <div className="p-5">
            <div className="hidden grid-cols-[1.2fr_2fr_1.2fr_.7fr_40px] gap-3 px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid">
              <span>Hạng mục</span><span>Diễn giải</span><span className="text-right">Số tiền (chưa VAT)</span><span>VAT %</span><span />
            </div>
            <div className="space-y-3">
              {lines.map((l, i) => (
                <div key={i} className="grid gap-2 rounded-xl bg-slate-50/60 p-3 md:grid-cols-[1.2fr_2fr_1.2fr_.7fr_40px] md:gap-3 md:bg-transparent md:p-0">
                  <Select aria-label="Hạng mục" value={l.categoryId ?? ''} onChange={(e) => patchLine(i, { categoryId: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Hạng mục…</option>
                    {meta.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                  <Input aria-label="Diễn giải" value={l.description} onChange={(e) => patchLine(i, { description: e.target.value })} placeholder="Diễn giải khoản chi" />
                  <MoneyInput aria-label="Số tiền" value={l.amount} onChange={(n) => patchLine(i, { amount: n })} placeholder="0" />
                  <Select aria-label="VAT" value={l.vatRate} onChange={(e) => patchLine(i, { vatRate: Number(e.target.value) })}>
                    {[0, 5, 8, 10].map((v) => <option key={v} value={v}>{v}%</option>)}
                  </Select>
                  <button type="button" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, k) => k !== i) : ls))} disabled={lines.length === 1}
                    aria-label="Xoá dòng" className="grid size-10 place-items-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
            <dl className="mt-5 ml-auto max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600"><dt>Cộng tiền hàng</dt><dd className="tabular">{fmtMoney(subtotal)}</dd></div>
              <div className="flex justify-between text-slate-600"><dt>Tiền VAT</dt><dd className="tabular">{fmtMoney(total - subtotal)}</dd></div>
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-2 text-base font-bold"><dt>Tổng thanh toán</dt><dd className="text-mega tabular text-xl">{fmtMoney(total)}</dd></div>
            </dl>
          </div>
        </Card>

        <Card>
          <CardHeader title="Kế toán xử lý" desc="Chọn kế toán viên phụ trách, hoặc để kế toán chi nhánh tự phân công" />
          <div className="p-5">
            <Field label="Kế toán viên">
              <Select value={accountantId ?? ''} onChange={(e) => setAccountantId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">Để kế toán tự phân công</option>
                {meta.data?.accountants.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
              </Select>
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title="Chứng từ đính kèm" desc={tpl?.require_attachment ? 'Biểu mẫu này bắt buộc đính kèm chứng từ (hoá đơn, hợp đồng, báo giá…)' : 'PDF, ảnh, Word, Excel · tối đa 15MB mỗi file'}
            action={
              <>
                <input ref={fileRef} type="file" multiple hidden onChange={(e) => upload(e.target.files)} accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.docx,.doc,.csv,.txt" />
                <Button variant="secondary" loading={busy === 'upload'} onClick={() => fileRef.current?.click()} icon={<FileUp className="size-4" />}>Chọn file</Button>
              </>
            } />
          <div className="p-5">
            {!attachments.length ? (
              <button type="button" onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-200 py-8 text-sm text-slate-500 transition hover:border-brand-300 hover:bg-brand-50/50">
                <Paperclip className="size-5 text-brand-500" /> Bấm để chọn chứng từ
              </button>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                {attachments.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                    <Paperclip className="size-4 text-brand-600" />
                    <a href={`/api/attachments/${a.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-brand-700">{a.filename}</a>
                    <span className="text-xs text-slate-500">{fmtSize(a.size)}</span>
                    <button onClick={() => removeAttachment(a.id)} aria-label="Xoá file" className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {/* Thanh hành động cố định */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/90 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
          <div className="text-sm"><span className="text-slate-500">Tổng thanh toán: </span><span className="text-lg font-bold tabular text-navy-800">{fmtMoney(total)}</span></div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={saveDraft} loading={busy === 'save'} icon={<Save className="size-4" />}>Lưu nháp</Button>
            <Button onClick={submit} loading={busy === 'submit'} icon={<Send className="size-4" />}>{resubmit ? 'Gửi lại để duyệt' : 'Gửi duyệt'}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
