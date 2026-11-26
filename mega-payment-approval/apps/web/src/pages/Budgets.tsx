import { useMemo, useState } from 'react';
import { Copy, Lock, Pencil, Plus, Trash2, TriangleAlert, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { localeOf, useLoc, useT } from '../lib/i18n';
import { fmtMoney, useFetch } from '../lib/format';
import { Button, Card, Empty, ErrorBox, Field, Modal, MoneyInput, PageHeader, Select, Spinner, Textarea, cx, useToast } from '../components/ui';
import { LevelChip, UsageBar, fmtCompact, levelOf } from '../components/charts';

type Row = Record<string, any>;

export default function Budgets() {
  const { companyId, company } = useAuth();
  const t = useT();
  const loc = useLoc();
  const toast = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getUTCFullYear());
  const [month, setMonth] = useState(now.getUTCMonth() + 1);
  const list = useFetch<{ items: Row[]; canManage: boolean }>(companyId ? `/api/budgets?companyId=${companyId}&year=${year}&month=${month}` : null);
  const meta = useFetch<{ departments: Row[]; categories: Row[] }>(companyId ? `/api/meta?companyId=${companyId}` : null);

  const [edit, setEdit] = useState<Row | null>(null);
  const [f, setF] = useState<Row>({});
  const [months, setMonths] = useState<Set<number>>(new Set());
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const items = list.data?.items ?? [];
  const canManage = !!list.data?.canManage;
  const monthName = (m: number) => new Date(Date.UTC(2026, m - 1, 1)).toLocaleDateString(localeOf(), { month: 'long', timeZone: 'UTC' });

  const totals = useMemo(() => {
    const budget = items.reduce((s, x) => s + Number(x.amount), 0);
    const actual = items.reduce((s, x) => s + Number(x.actual), 0);
    const pending = items.reduce((s, x) => s + Number(x.pending), 0);
    return { budget, actual, pending, remaining: budget - actual - pending, over: items.filter((x) => Number(x.actual) + Number(x.pending) > Number(x.amount)).length };
  }, [items]);

  const groups = useMemo(() => {
    const m = new Map<number, { name: string; name_vi: string | null; rows: Row[] }>();
    for (const x of items) {
      if (!m.has(x.department_id)) m.set(x.department_id, { name: x.department_name, name_vi: x.department_name_vi, rows: [] });
      m.get(x.department_id)!.rows.push(x);
    }
    return [...m.entries()];
  }, [items]);

  const openNew = () => { setErr(''); setEdit({}); setF({ departmentId: '', categoryId: '', amount: 0, block: false, note: '' }); setMonths(new Set([month])); };
  const openEdit = (x: Row) => { setErr(''); setEdit(x); setF({ departmentId: x.department_id, categoryId: x.category_id, amount: Number(x.amount), block: x.block_on_exceed, note: x.note ?? '' }); };

  async function save() {
    setBusy(true); setErr('');
    try {
      if (edit?.id) await api.put(`/api/budgets/${edit.id}`, { amount: f.amount, blockOnExceed: !!f.block, note: f.note || null });
      else await api.post('/api/budgets', { companyId, departmentId: Number(f.departmentId), categoryId: Number(f.categoryId), year, months: [...months].sort((a, b) => a - b), amount: f.amount, blockOnExceed: !!f.block, note: f.note || undefined });
      toast('ok', t('Budget saved')); setEdit(null); list.reload();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function remove(x: Row) {
    if (!confirm(t('Remove this budget line?'))) return;
    try { await api.del(`/api/budgets/${x.id}`); toast('ok', t('Budget line removed')); list.reload(); } catch (e: any) { toast('err', e.message); }
  }
  async function copyPrev() {
    const py = month === 1 ? year - 1 : year; const pm = month === 1 ? 12 : month - 1;
    try {
      const r = await api.post('/api/budgets/copy', { companyId, fromYear: py, fromMonth: pm, toYear: year, toMonth: month });
      toast('ok', t('{n} lines copied from {month}', { n: r.copied, month: `${monthName(pm)} ${py}` })); list.reload();
    } catch (e: any) { toast('err', e.message); }
  }

  const cards = [
    { label: 'Budget', value: totals.budget, tone: 'text-ink' },
    { label: 'Actual (approved + paid)', value: totals.actual, tone: 'text-ink' },
    { label: 'Pending approval', value: totals.pending, tone: 'text-amber-700' },
    { label: 'Remaining', value: totals.remaining, tone: totals.remaining < 0 ? 'text-red-700' : 'text-emerald-700' },
  ];

  return (
    <div className="fade-up">
      <PageHeader title={t('Budgets')} desc={`${company ? loc(company) : ''} · ${t('Monthly budget per department and category')}`}
        actions={canManage ? <>
          <Button variant="secondary" onClick={copyPrev} icon={<Copy className="size-4" />}>{t('Copy previous month')}</Button>
          <Button onClick={openNew} icon={<Plus className="size-4" />}>{t('Add budget line')}</Button>
        </> : undefined} />

      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <select aria-label={t('Month')} value={month} onChange={(e) => setMonth(Number(e.target.value))} className="h-9 rounded-lg bg-white px-3 text-sm font-medium ring-1 ring-slate-200">
          {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{monthName(i + 1)}</option>)}
        </select>
        <select aria-label={t('Year')} value={year} onChange={(e) => setYear(Number(e.target.value))} className="h-9 rounded-lg bg-white px-3 text-sm font-medium ring-1 ring-slate-200">
          {[now.getUTCFullYear() - 1, now.getUTCFullYear(), now.getUTCFullYear() + 1].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        {!canManage && <span className="text-xs text-slate-500">{t('View only. Budgets are managed by the Finance director or CEO.')}</span>}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="p-4"><p className="text-[13px] text-slate-500">{t(c.label)}</p><p className={cx('mt-1 text-xl font-bold tabular', c.tone)}>{fmtMoney(c.value)}</p></Card>
        ))}
      </div>
      {totals.over > 0 && (
        <div className="mb-5 flex items-center gap-2.5 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-800 ring-1 ring-red-200"><TriangleAlert className="size-4" />{t('{n} budget lines are over budget this month', { n: totals.over })}</div>
      )}

      {list.loading ? <Spinner /> : list.error ? <ErrorBox message={list.error} /> : !items.length ? (
        <Card><Empty icon={<Wallet className="size-6" />} title={t('No budget for this month')} desc={canManage ? t('Add a budget line or copy last month’s budget.') : t('No budget has been set for this month.')} /></Card>
      ) : (
        <div className="space-y-5">
          {groups.map(([id, g]) => {
            const gb = g.rows.reduce((s, x) => s + Number(x.amount), 0);
            const gu = g.rows.reduce((s, x) => s + Number(x.actual) + Number(x.pending), 0);
            return (
              <Card key={id}>
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
                  <h3 className="text-[15px] font-semibold">{loc(g)}</h3>
                  <div className="flex items-center gap-3 text-sm"><span className="text-slate-500 tabular">{fmtCompact(gu)} / {fmtCompact(gb)} ₫</span><LevelChip level={levelOf(gb ? gu / gb : null)} pct={gb ? gu / gb : null} /></div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
                      <th className="px-5 py-2.5 font-semibold">{t('Category')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Budget')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Actual')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Pending')}</th>
                      <th className="w-52 px-3 py-2.5 font-semibold">{t('Used')}</th><th className="px-3 py-2.5 font-semibold">{t('When exceeded')}</th>{canManage && <th className="px-5 py-2.5" />}
                    </tr></thead>
                    <tbody className="divide-y divide-slate-100">
                      {g.rows.map((x) => {
                        const used = Number(x.actual) + Number(x.pending);
                        const u = Number(x.amount) ? used / Number(x.amount) : null;
                        return (
                          <tr key={x.id} className="hover:bg-brand-50/30">
                            <td className="px-5 py-3 font-medium">{loc({ name: x.category_name, name_vi: x.category_name_vi })}{x.note && <span className="block text-xs font-normal text-slate-400">{x.note}</span>}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular">{fmtMoney(x.amount)}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right tabular text-slate-600">{fmtMoney(x.actual)}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-right tabular text-amber-700">{fmtMoney(x.pending)}</td>
                            <td className="px-3 py-3"><UsageBar used={used} budget={Number(x.amount)} /><div className="mt-1"><LevelChip level={levelOf(u)} pct={u} /></div></td>
                            <td className="px-3 py-3">{x.block_on_exceed
                              ? <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700"><Lock className="size-3" />{t('Block')}</span>
                              : <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600"><TriangleAlert className="size-3" />{t('Warn only')}</span>}</td>
                            {canManage && <td className="whitespace-nowrap px-5 py-3 text-right">
                              <button onClick={() => openEdit(x)} aria-label={t('Edit')} className="grid inline-grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"><Pencil className="size-4" /></button>
                              <button onClick={() => remove(x)} aria-label={t('Remove')} className="ml-1 inline-grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /></button>
                            </td>}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? t('Edit budget line') : t('Add budget line')}
        footer={<><Button variant="secondary" onClick={() => setEdit(null)}>{t('Cancel')}</Button><Button loading={busy} disabled={!edit?.id && (!f.departmentId || !f.categoryId || !months.size)} onClick={save}>{t('Save')}</Button></>}>
        <div className="space-y-4">
          {!edit?.id && <>
            <Field label={t('Department')} required>
              <Select value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}><option value="">{t('— Select a department —')}</option>{meta.data?.departments.map((d) => <option key={d.id} value={d.id}>{loc(d)}</option>)}</Select>
            </Field>
            <Field label={t('Category')} required>
              <Select value={f.categoryId} onChange={(e) => setF({ ...f, categoryId: e.target.value })}><option value="">{t('Category…')}</option>{meta.data?.categories.map((c) => <option key={c.id} value={c.id}>{loc(c)}</option>)}</Select>
            </Field>
          </>}
          {edit?.id && <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm"><b>{loc({ name: edit.department_name, name_vi: edit.department_name_vi })}</b> · {loc({ name: edit.category_name, name_vi: edit.category_name_vi })} · {monthName(month)} {year}</p>}
          <Field label={t('Budget amount (VND)')} required><MoneyInput value={f.amount} onChange={(n) => setF({ ...f, amount: n })} placeholder="0" /></Field>
          {!edit?.id && (
            <div>
              <div className="mb-1.5 flex items-center justify-between"><span className="text-[13px] font-medium text-slate-700">{t('Apply to months')} ({year})</span>
                <span className="flex gap-3 text-xs font-semibold text-brand-700"><button type="button" onClick={() => setMonths(new Set([month]))}>{t('This month')}</button><button type="button" onClick={() => setMonths(new Set(Array.from({ length: 12 }, (_, i) => i + 1)))}>{t('Whole year')}</button></span></div>
              <div className="grid grid-cols-4 gap-1.5">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <button key={m} type="button" aria-pressed={months.has(m)} onClick={() => setMonths((s) => { const n = new Set(s); n.has(m) ? n.delete(m) : n.add(m); return n; })}
                    className={cx('rounded-lg py-1.5 text-xs font-semibold ring-1 transition', months.has(m) ? 'bg-mega text-white ring-transparent' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')}>{monthName(m).slice(0, 3)}</button>
                ))}
              </div>
            </div>
          )}
          <fieldset>
            <legend className="mb-1.5 text-[13px] font-medium text-slate-700">{t('When the budget is exceeded')}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {[[false, 'Warn only', 'Requests can still be submitted; approvers see an over-budget flag.', TriangleAlert], [true, 'Block', 'Requests that would exceed the budget cannot be submitted.', Lock]].map(([v, l, d, Icon]: any) => (
                <button key={String(v)} type="button" aria-pressed={!!f.block === v} onClick={() => setF({ ...f, block: v })}
                  className={cx('rounded-xl p-3 text-left ring-1 transition', !!f.block === v ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-slate-200 hover:bg-slate-50')}>
                  <span className="flex items-center gap-1.5 text-sm font-semibold"><Icon className={cx('size-4', v ? 'text-red-600' : 'text-amber-600')} />{t(l)}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{t(d)}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <Field label={t('Note')}><Textarea value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={500} /></Field>
          {err && <ErrorBox message={err} />}
        </div>
      </Modal>
    </div>
  );
}
