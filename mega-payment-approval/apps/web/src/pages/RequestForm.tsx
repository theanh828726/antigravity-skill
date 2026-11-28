import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, FileUp, Paperclip, Plus, Save, Send, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { getLang, useLang, useLoc, useT } from '../lib/i18n';
import { vndWordsEn, vndWordsVi } from '../lib/words';
import { fmtMoney, fmtSize, toDateInput, useFetch } from '../lib/format';
import { Button, Card, CardHeader, ErrorBox, Field, Input, MoneyInput, PageHeader, Select, Spinner, Textarea, useToast } from '../components/ui';
import { LevelChip, UsageBar, fmtCompact, levelOf } from '../components/charts';

interface Line { categoryId: number | null; description: string; amount: number; vatRate: number }
export interface TemplateField {
  key: string; label: string; label_vi?: string; type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';
  required?: boolean; options?: string[]; options_vi?: string[];
}
interface Meta {
  departments: any[]; categories: any[];
  templates: { id: number; name: string; name_vi: string | null; description: string | null; description_vi: string | null; fields: TemplateField[]; require_attachment: boolean }[];
  accountants: { id: number; full_name: string }[];
}

export const fieldLabel = (f: TemplateField) => (getLang() === 'vi' && f.label_vi ? f.label_vi : f.label);
export const optionLabel = (f: TemplateField, value: string) => {
  const i = f.options?.indexOf(value) ?? -1;
  return getLang() === 'vi' && i >= 0 && f.options_vi?.[i] ? f.options_vi[i] : value;
};

const emptyLine = (): Line => ({ categoryId: null, description: '', amount: 0, vatRate: 0 });

export default function RequestForm() {
  const { id } = useParams();
  const editId = id ? Number(id) : null;
  const nav = useNavigate();
  const toast = useToast();
  const t = useT();
  const loc = useLoc();
  const { me, companyId: ctxCompany, company } = useAuth();
  const { lang } = useLang();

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

  const tpl = meta.data?.templates.find((x) => x.id === templateId) ?? null;
  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.amount, 0), [lines]);
  const total = useMemo(() => lines.reduce((s, l) => s + Math.round(l.amount * (1 + l.vatRate / 100)), 0), [lines]);
  const lastNote = useMemo(() => [...(existing.data?.events ?? [])].reverse().find((e: any) => e.action === 'returned' || e.action === 'rejected') ?? null, [existing.data]);

  const patchLine = (i: number, p: Partial<Line>) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...p } : l)));

  // Live budget check (debounced): shows remaining budget and whether submission would be blocked
  const [bp, setBp] = useState<{ rows: any[]; blocked: boolean; exceeded: boolean } | null>(null);
  const lineKey = JSON.stringify(lines.map((l) => [l.categoryId, l.amount, l.vatRate]));
  useEffect(() => {
    const ls = lines.filter((l) => l.categoryId && l.amount > 0);
    if (!companyId || !departmentId || !ls.length) { setBp(null); return; }
    const h = setTimeout(() => {
      api.post('/api/budget/preview', { companyId, departmentId, excludeId: savedId, lines: ls.map((l) => ({ categoryId: l.categoryId, amount: l.amount, vatRate: l.vatRate })) })
        .then(setBp).catch(() => setBp(null));
    }, 450);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, departmentId, savedId, lineKey]);

  const payload = () => ({
    companyId, templateId, departmentId, title, payeeName, payeeBank, payeeAccount, description,
    dueDate: dueDate || null, formData, accountantId,
    lines: lines.filter((l) => l.description.trim() || l.amount > 0).map((l) => ({ ...l, description: l.description.trim() || '—' })),
  });

  async function persist(): Promise<number> {
    if (!title.trim()) throw new Error(t('Enter a request title'));
    const res = savedId ? await api.put(`/api/requests/${savedId}`, payload()) : await api.post('/api/requests', payload());
    setSavedId(res.id);
    return res.id;
  }

  async function saveDraft() {
    setError(''); setBusy('save');
    try {
      const rid = await persist();
      toast('ok', t('Draft saved'));
      if (!editId) nav(`/requests/${rid}/edit`, { replace: true });
    } catch (e: any) { setError(e.message); } finally { setBusy(null); }
  }

  async function submit() {
    setError(''); setBusy('submit');
    try {
      const rid = await persist();
      const res = await api.post(`/api/requests/${rid}/submit`, {});
      toast('ok', t('Submitted for approval · {code}', { code: res.code }));
      nav(`/requests/${rid}`, { replace: true });
    } catch (e: any) {
      setError(e.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally { setBusy(null); }
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(''); setBusy('upload');
    try {
      const rid = savedId ?? (await persist());
      if (!editId && !savedId) nav(`/requests/${rid}/edit`, { replace: true });
      for (const f of Array.from(files)) {
        const a = await api.upload(`/api/requests/${rid}/attachments`, f);
        setAttachments((l) => [...l, a]);
      }
    } catch (e: any) { setError(e.message); } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeAttachment(aid: number) {
    try { await api.del(`/api/attachments/${aid}`); setAttachments((l) => l.filter((a) => a.id !== aid)); } catch (e: any) { setError(e.message); }
  }

  if (editId && existing.loading) return <Spinner />;
  if (editId && existing.error) return <ErrorBox message={existing.error} />;
  if (editId && existing.data && !['draft', 'returned', 'rejected'].includes(existing.data.status)) {
    return <ErrorBox message={t('The request is in the approval process and cannot be edited')} />;
  }
  const resubmit = existing.data && ['returned', 'rejected'].includes(existing.data.status);

  return (
    <div className="fade-up pb-28">
      <PageHeader
        title={resubmit ? t('Edit & resubmit') : editId ? t('Edit request') : t('New payment request')}
        desc={`${company ? loc(company) : ''}${existing.data?.code ? ' · ' + existing.data.code : ''}`}
      />

      {resubmit && lastNote && (
        <div className="mb-5 flex gap-3 rounded-2xl bg-orange-50 p-4 ring-1 ring-orange-200">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-orange-600" />
          <div className="text-sm">
            <p className="font-semibold text-orange-900">
              {lastNote.action === 'rejected' ? t('Rejected by {name}', { name: lastNote.actor_name }) : t('Returned by {name}', { name: lastNote.actor_name })}
            </p>
            <p className="mt-0.5 text-orange-800">{lastNote.note || t('No note.')}</p>
            <p className="mt-1 text-xs text-orange-700">{t('Edit as requested and resubmit. The full processing history is kept for reference.')}</p>
          </div>
        </div>
      )}
      {error && <div className="mb-5"><ErrorBox message={error} /></div>}

      <div className="space-y-5">
        <Card>
          <CardHeader title={t('General information')} />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label={t('Payment type (form)')} required>
              <Select value={templateId ?? ''} onChange={(e) => { setTemplateId(e.target.value ? Number(e.target.value) : null); setFormData({}); }}>
                <option value="">{t('— Select a form —')}</option>
                {meta.data?.templates.map((x) => <option key={x.id} value={x.id}>{loc(x)}</option>)}
              </Select>
            </Field>
            <Field label={t('Department')}>
              <Select value={departmentId ?? ''} onChange={(e) => setDepartmentId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">{t('— Select a department —')}</option>
                {meta.data?.departments.map((d) => <option key={d.id} value={d.id}>{loc(d)}</option>)}
              </Select>
            </Field>
            <Field label={t('Request title')} required className="sm:col-span-2">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('e.g. Warehouse rent – December')} maxLength={300} />
            </Field>
            <Field label={t('Payment due date')}><Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></Field>
            {tpl && loc(tpl, 'description') && <p className="self-end rounded-xl bg-brand-50 px-3.5 py-2.5 text-xs text-brand-800 ring-1 ring-brand-100">{loc(tpl, 'description')}</p>}
            <Field label={t('Notes / extra explanation')} className="sm:col-span-2">
              <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t('Extra information for approvers (optional)')} />
            </Field>
          </div>
        </Card>

        {tpl && tpl.fields.length > 0 && (
          <Card>
            <CardHeader title={loc(tpl)} desc={t('Information required by the selected form')} />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              {tpl.fields.map((f) => {
                const v = formData[f.key] ?? (f.type === 'checkbox' ? false : '');
                const set = (x: any) => setFormData((d) => ({ ...d, [f.key]: x }));
                if (f.type === 'checkbox') {
                  return (
                    <label key={f.key} className="flex cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3.5 text-sm leading-snug text-slate-700 ring-1 ring-slate-200 sm:col-span-2">
                      <input type="checkbox" checked={!!v} onChange={(e) => set(e.target.checked)} className="mt-0.5 size-5 shrink-0 rounded accent-brand-600" />
                      <span>{fieldLabel(f)} {f.required && <span className="text-red-500">*</span>}</span>
                    </label>
                  );
                }
                return (
                  <Field key={f.key} label={fieldLabel(f)} required={f.required} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                    {f.type === 'textarea' ? <Textarea value={v} onChange={(e) => set(e.target.value)} />
                      : f.type === 'select' ? (
                        <Select value={v} onChange={(e) => set(e.target.value)}>
                          <option value="">{t('— Select —')}</option>
                          {f.options?.map((o) => <option key={o} value={o}>{optionLabel(f, o)}</option>)}
                        </Select>
                      ) : <Input type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : 'text'} value={v} onChange={(e) => set(e.target.value)} />}
                  </Field>
                );
              })}
            </div>
          </Card>
        )}

        <Card>
          <CardHeader title={t('Payee')} desc={t('Person or organisation receiving the payment')} />
          <div className="grid gap-4 p-5 sm:grid-cols-3">
            <Field label={t('Payee name')} required className="sm:col-span-3"><Input value={payeeName} onChange={(e) => setPayeeName(e.target.value)} /></Field>
            <Field label={t('Bank')} className="sm:col-span-2"><Input value={payeeBank} onChange={(e) => setPayeeBank(e.target.value)} placeholder={t('e.g. Vietcombank – Tan Binh branch')} /></Field>
            <Field label={t('Account number')}><Input value={payeeAccount} onChange={(e) => setPayeeAccount(e.target.value)} inputMode="numeric" /></Field>
          </div>
        </Card>

        <Card>
          <CardHeader title={t('Expense details')} desc={t('Each line is tied to an expense category so budgets can be tracked')}
            action={<Button variant="secondary" onClick={() => setLines((l) => [...l, emptyLine()])} icon={<Plus className="size-4" />}>{t('Add line')}</Button>} />
          <div className="p-5">
            <div className="hidden grid-cols-[1.2fr_2fr_1.2fr_.7fr_40px] gap-3 px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 md:grid">
              <span>{t('Category')}</span><span>{t('Description')}</span><span className="text-right">{t('Amount (excl. VAT)')}</span><span>{t('VAT %')}</span><span />
            </div>
            <div className="space-y-3">
              {lines.map((l, i) => (
                <div key={i} className="grid gap-2 rounded-xl bg-slate-50/60 p-3 md:grid-cols-[1.2fr_2fr_1.2fr_.7fr_40px] md:gap-3 md:bg-transparent md:p-0">
                  <Select aria-label={t('Category')} value={l.categoryId ?? ''} onChange={(e) => patchLine(i, { categoryId: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">{t('Category…')}</option>
                    {meta.data?.categories.map((c) => <option key={c.id} value={c.id}>{loc(c)}</option>)}
                  </Select>
                  <Input aria-label={t('Description')} value={l.description} onChange={(e) => patchLine(i, { description: e.target.value })} placeholder={t('Describe the expense')} />
                  <MoneyInput aria-label={t('Amount')} value={l.amount} onChange={(n) => patchLine(i, { amount: n })} placeholder="0" />
                  <Select aria-label="VAT" value={l.vatRate} onChange={(e) => patchLine(i, { vatRate: Number(e.target.value) })}>
                    {[0, 5, 8, 10].map((v) => <option key={v} value={v}>{v}%</option>)}
                  </Select>
                  <button type="button" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, k) => k !== i) : ls))} disabled={lines.length === 1}
                    aria-label={t('Remove line')} className="grid size-10 place-items-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 className="size-4" /></button>
                </div>
              ))}
            </div>
            <dl className="ml-auto mt-5 max-w-xs space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600"><dt>{t('Subtotal')}</dt><dd className="tabular">{fmtMoney(subtotal)}</dd></div>
              <div className="flex justify-between text-slate-600"><dt>{t('VAT')}</dt><dd className="tabular">{fmtMoney(total - subtotal)}</dd></div>
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-2 text-base font-bold"><dt>{t('Total payment')}</dt><dd className="text-mega tabular text-xl">{fmtMoney(total)}</dd></div>
              {total > 0 && <p className="text-right text-xs italic text-slate-500">{t('In words')}: {lang === 'vi' ? vndWordsVi(total) : vndWordsEn(total)}</p>}
            </dl>
          </div>
        </Card>

        {bp && bp.rows.length > 0 && (
          <Card>
            <CardHeader title={t('Budget check')} desc={t('Monthly budget of your department for the categories above')} />
            <div className="space-y-4 p-5">
              {bp.blocked && <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800 ring-1 ring-red-200">{t('Submission is blocked: this request would exceed a budget that does not allow overspending.')}</div>}
              {bp.exceeded && !bp.blocked && <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 ring-1 ring-amber-200">{t('This request exceeds the budget. You can still submit it; approvers will see an over-budget warning.')}</div>}
              {bp.rows.map((r) => {
                const used = (r.actual ?? 0) + (r.pending ?? 0) + r.thisRequest;
                return (
                  <div key={r.categoryId}>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-semibold">{loc({ name: r.categoryName, name_vi: r.categoryNameVi })}</span>
                      {r.budget === null ? <span className="text-xs text-slate-400">{t('No budget set. Not checked.')}</span> : <LevelChip level={levelOf(r.utilization)} pct={r.utilization} />}
                    </div>
                    {r.budget !== null && <>
                      <UsageBar used={used} budget={r.budget} />
                      <p className="mt-1 text-xs tabular text-slate-500">
                        {t('Budget')} {fmtCompact(r.budget)} ₫ · {t('Already used')} {fmtCompact(r.actual + r.pending)} ₫ · {t('This request')} {fmtCompact(r.thisRequest)} ₫ ·{' '}
                        <b className={r.exceeded ? 'text-red-700' : 'text-emerald-700'}>{r.exceeded ? `${t('Over by')} ${fmtCompact(r.projected - r.budget)} ₫` : `${t('Left after this request')} ${fmtCompact(r.budget - r.projected)} ₫`}</b>
                        {r.block && <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">{t('Blocks when exceeded')}</span>}
                      </p>
                    </>}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        <Card>
          <CardHeader title={t('Accountant')} desc={t('Pick an accountant, or let the branch accounting team assign one')} />
          <div className="p-5">
            <Field label={t('Accountant')}>
              <Select value={accountantId ?? ''} onChange={(e) => setAccountantId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">{t('Let accounting assign')}</option>
                {meta.data?.accountants.map((a) => <option key={a.id} value={a.id}>{a.full_name}</option>)}
              </Select>
            </Field>
          </div>
        </Card>

        <Card>
          <CardHeader title={t('Attached documents')} desc={tpl?.require_attachment ? t('This form requires supporting documents (invoice, contract, quotation…)') : t('PDF, images, Word, Excel · up to 15MB each')}
            action={<>
              <input ref={fileRef} type="file" multiple hidden onChange={(e) => upload(e.target.files)} accept=".pdf,.png,.jpg,.jpeg,.xlsx,.xls,.docx,.doc,.csv,.txt" />
              <Button variant="secondary" loading={busy === 'upload'} onClick={() => fileRef.current?.click()} icon={<FileUp className="size-4" />}>{t('Choose files')}</Button>
            </>} />
          <div className="p-5">
            {!attachments.length ? (
              <button type="button" onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-slate-200 py-8 text-sm text-slate-500 transition hover:border-brand-300 hover:bg-brand-50/50">
                <Paperclip className="size-5 text-brand-500" /> {t('Click to choose documents')}
              </button>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200">
                {attachments.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                    <Paperclip className="size-4 text-brand-600" />
                    <a href={`/api/attachments/${a.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-brand-700">{a.filename}</a>
                    <span className="text-xs text-slate-500">{fmtSize(a.size)}</span>
                    <button onClick={() => removeAttachment(a.id)} aria-label={t('Remove file')} className="grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/90 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
          <div className="text-sm"><span className="text-slate-500">{t('Total payment')}: </span><span className="text-lg font-bold tabular text-navy-800">{fmtMoney(total)}</span></div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={saveDraft} loading={busy === 'save'} icon={<Save className="size-4" />}>{t('Save draft')}</Button>
            <Button onClick={submit} loading={busy === 'submit'} disabled={!!bp?.blocked} icon={<Send className="size-4" />}>{resubmit ? t('Resubmit for approval') : t('Submit for approval')}</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
