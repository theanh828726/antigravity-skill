import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ClipboardCheck, OctagonAlert, RotateCcw, Search, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLoc, useT } from '../lib/i18n';
import { APPROVER_LABEL, fmtAge, fmtDate, fmtMoney, useFetch } from '../lib/format';
import { Button, Card, Empty, Input, PageHeader, Spinner, cx, useToast } from '../components/ui';
import { PinModal, type NoteMode } from '../components/PinModal';

type Act = 'approve' | 'return' | 'reject';

export default function Approvals() {
  const { companyId } = useAuth();
  const t = useT();
  const loc = useLoc();
  const toast = useToast();
  const { data, loading, reload } = useFetch<{ items: any[] }>(companyId ? `/api/approvals/inbox?companyId=${companyId}` : null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [q, setQ] = useState('');
  const [act, setAct] = useState<Act | null>(null);
  const [failures, setFailures] = useState<{ id: number; error: string }[]>([]);

  const items = useMemo(() => (data?.items ?? []).filter((i) => !q || `${i.code} ${i.title} ${i.requester_name} ${i.payee_name}`.toLowerCase().includes(q.toLowerCase())), [data, q]);
  const allSelected = items.length > 0 && items.every((i) => sel.has(i.id));
  const selected = items.filter((i) => sel.has(i.id));
  const selectedTotal = selected.reduce((s, i) => s + i.total_amount, 0);

  const toggle = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSel(allSelected ? new Set() : new Set(items.map((i) => i.id)));

  const cfg: Record<Act, { title: string; confirm: string; note: NoteMode; desc: string }> = {
    approve: { title: t('Approve selected requests'), confirm: t('Approve {n}', { n: selected.length }), note: 'optional', desc: t('{n} requests · {amount} in total', { n: selected.length, amount: fmtMoney(selectedTotal) }) },
    return: { title: t('Return selected requests'), confirm: t('Return {n}', { n: selected.length }), note: 'required', desc: t('Requesters can edit and resubmit. A reason is required.') },
    reject: { title: t('Reject selected requests'), confirm: t('Reject {n}', { n: selected.length }), note: 'required', desc: t('Requesters can still edit and resubmit after a rejection. A reason is required.') },
  };

  async function confirm(pin: string, note: string) {
    const res = await api.post<{ results: { id: number; ok: boolean; error?: string }[]; okCount: number }>('/api/approvals/act', {
      ids: selected.map((i) => i.id), action: act, pin, note: note || undefined,
    });
    const bad = res.results.filter((r) => !r.ok) as { id: number; error: string }[];
    setFailures(bad);
    const label = act === 'approve' ? t('approved') : act === 'return' ? t('returned') : t('rejected');
    toast(bad.length ? 'err' : 'ok', bad.length ? t('{ok} {label}, {bad} failed', { ok: res.okCount, label, bad: bad.length }) : t('{ok} requests {label}', { ok: res.okCount, label }));
    setSel(new Set());
    setAct(null);
    reload();
  }

  return (
    <div className="fade-up pb-24">
      <PageHeader title={t('Approvals')} desc={t('Requests waiting for your decision. Select several and approve them with one PIN.')} />

      {failures.length > 0 && (
        <div role="alert" className="mb-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">
          <p className="font-semibold">{t('Some requests could not be processed')}</p>
          <ul className="mt-1 list-inside list-disc">{failures.map((f) => <li key={f.id}>#{f.id}: {f.error}</li>)}</ul>
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <p className="text-sm text-slate-500">{t('{n} requests waiting', { n: data?.items.length ?? 0 })}</p>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search code, title, requester…')} className="w-64 pl-9" aria-label={t('Search')} />
          </div>
        </div>

        {loading ? <Spinner /> : !items.length ? (
          <Empty icon={<ClipboardCheck className="size-6" />} title={t('You are all caught up')} desc={t('No requests are waiting for your approval right now.')} />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="w-12 px-5 py-3"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label={t('Select all')} className="size-4 accent-brand-600" /></th>
                    <th className="px-3 py-3 font-semibold">{t('Request')}</th>
                    <th className="px-3 py-3 font-semibold">{t('Requester')}</th>
                    <th className="px-3 py-3 font-semibold">{t('Your step')}</th>
                    <th className="px-3 py-3 text-right font-semibold">{t('Amount')}</th>
                    <th className="px-5 py-3 text-right font-semibold">{t('Waiting')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((r) => (
                    <tr key={r.id} className={cx('transition', sel.has(r.id) ? 'bg-brand-50/60' : 'hover:bg-brand-50/30')}>
                      <td className="px-5 py-3.5"><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`${t('Select')} ${r.code}`} className="size-4 accent-brand-600" /></td>
                      <td className="max-w-xs px-3 py-3.5">
                        <Link to={`/requests/${r.id}`} className="block truncate font-semibold hover:text-brand-700">{r.title}</Link>
                        <span className="font-mono text-xs text-slate-500">{r.code}</span>
                        {r.round > 1 && <span className="ml-2 rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">{t('resubmitted')}</span>}
                        {r.over_budget && <span className="ml-2 inline-flex items-center gap-1 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700"><OctagonAlert className="size-3" />{t('Over budget')}</span>}
                      </td>
                      <td className="px-3 py-3.5 text-slate-600">{r.requester_name.replace(/\s*\(.*\)/, '')}<span className="block text-xs text-slate-400">{loc({ name: r.department_name, name_vi: r.department_name_vi })}</span></td>
                      <td className="px-3 py-3.5">
                        <span className="rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{t(APPROVER_LABEL[r.approver_type])}</span>
                        <span className="ml-1.5 text-xs text-slate-400">{r.step_index}/{r.step_total}</span>
                        {r.on_behalf_name && <span className="mt-1 block text-xs text-brand-700">{t('on behalf of {name}', { name: r.on_behalf_name.replace(/\s*\(.*\)/, '') })}</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold tabular">{fmtMoney(r.total_amount)}</td>
                      <td className="px-5 py-3.5 text-right text-slate-500" title={fmtDate(r.activated_at)}>{fmtAge(r.activated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-slate-100 md:hidden">
              {items.map((r) => (
                <li key={r.id} className={cx('flex gap-3 px-4 py-3.5', sel.has(r.id) && 'bg-brand-50/60')}>
                  <input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} aria-label={`${t('Select')} ${r.code}`} className="mt-1 size-5 accent-brand-600" />
                  <Link to={`/requests/${r.id}`} className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{r.title}</p>
                    <p className="text-xs text-slate-500">{r.requester_name.replace(/\s*\(.*\)/, '')} · {fmtAge(r.activated_at)}</p>
                    <p className="mt-1 text-sm font-semibold tabular">{fmtMoney(r.total_amount)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {selected.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 shadow-[0_-8px_24px_-12px_rgba(15,31,46,.2)] backdrop-blur lg:left-64">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
            <div className="text-sm"><span className="font-bold text-navy-800">{t('{n} selected', { n: selected.length })}</span> <span className="text-slate-500">· {fmtMoney(selectedTotal)}</span></div>
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => setSel(new Set())}>{t('Clear')}</Button>
              <Button variant="danger" onClick={() => setAct('reject')} icon={<X className="size-4" />}>{t('Reject')}</Button>
              <Button variant="secondary" onClick={() => setAct('return')} icon={<RotateCcw className="size-4" />}>{t('Return')}</Button>
              <Button onClick={() => setAct('approve')} icon={<Check className="size-4" />}>{t('Approve')}</Button>
            </div>
          </div>
        </div>
      )}

      {act && <PinModal open onClose={() => setAct(null)} title={cfg[act].title} desc={cfg[act].desc} confirmLabel={cfg[act].confirm} danger={act === 'reject'} noteMode={cfg[act].note} onConfirm={confirm} />}
    </div>
  );
}
