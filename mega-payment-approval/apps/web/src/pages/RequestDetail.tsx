import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, Building2, FileDown, OctagonAlert, Printer, CalendarClock, Check, CheckCircle2, CircleDashed, Clock3, Download, Pencil, RotateCcw, Trash2, User2, UserCog, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useLoc, useT } from '../lib/i18n';
import { APPROVER_LABEL, EVENT_LABEL, fmtDate, fmtDateTime, fmtMoney, fmtSize, useFetch, type Status } from '../lib/format';
import { Button, Card, CardHeader, ErrorBox, Spinner, StatusBadge, cx, useToast } from '../components/ui';
import { LevelChip, UsageBar, fmtCompact, levelOf } from '../components/charts';
import { useLang } from '../lib/i18n';
import { vndWordsEn, vndWordsVi } from '../lib/words';
import { PinModal, type NoteMode } from '../components/PinModal';
import AccountingActions from '../components/AccountingActions';
import { fieldLabel, optionLabel } from './RequestForm';

const EVENT_TONE: Record<string, string> = {
  created: 'bg-slate-400', updated: 'bg-slate-400', submitted: 'bg-brand-500', resubmitted: 'bg-brand-500',
  approved: 'bg-emerald-500', returned: 'bg-orange-500', rejected: 'bg-red-500', cancelled: 'bg-slate-400',
  assigned: 'bg-navy-600', paid: 'bg-emerald-600',
};

type Act = 'approve' | 'return' | 'reject';

export default function RequestDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const toast = useToast();
  const t = useT();
  const loc = useLoc();
  const { me } = useAuth();
  const { data: r, loading, error, reload } = useFetch<any>(`/api/requests/${id}`);
  const [act, setAct] = useState<Act | null>(null);
  const { lang } = useLang();

  if (loading) return <Spinner />;
  if (error || !r) return <ErrorBox message={error ?? t('Request not found')} />;

  const mine = r.requester_id === me?.id;
  const editable = mine && ['draft', 'returned', 'rejected'].includes(r.status);
  const cancellable = mine && ['draft', 'pending', 'returned', 'rejected'].includes(r.status);
  const deletable = mine && r.status === 'draft' && !r.code;
  const subtotal = r.lines.reduce((s: number, l: any) => s + l.amount, 0);
  const fieldRows = (r.template_fields ?? []).filter((f: any) => r.form_data?.[f.key] !== undefined && r.form_data?.[f.key] !== '');
  const lastIssue = [...r.events].reverse().find((e: any) => ['returned', 'rejected'].includes(e.action));
  const visibleSteps = r.steps.filter((s: any) => s.status !== 'skipped');

  async function cancel() {
    if (!confirm(t('Cancel this request? This cannot be undone.'))) return;
    try { await api.post(`/api/requests/${r.id}/cancel`, {}); toast('ok', t('Request cancelled')); reload(); } catch (e: any) { toast('err', e.message); }
  }
  async function remove() {
    if (!confirm(t('Delete this draft?'))) return;
    try { await api.del(`/api/requests/${r.id}`); toast('ok', t('Draft deleted')); nav('/requests'); } catch (e: any) { toast('err', e.message); }
  }
  async function decide(pin: string, note: string) {
    const res = await api.post('/api/approvals/act', { ids: [r.id], action: act, pin, note: note || undefined });
    const item = res.results[0];
    if (!item.ok) throw new Error(item.error);
    toast('ok', act === 'approve' ? t('Approved') : act === 'return' ? t('Returned to the requester') : t('Rejected'));
    setAct(null);
    reload();
  }
  const actCfg: Record<Act, { title: string; confirm: string; note: NoteMode; desc: string }> = {
    approve: { title: t('Approve request'), confirm: t('Approve'), note: 'optional', desc: t('{code} · {amount}', { code: r.code ?? '', amount: fmtMoney(r.total_amount) }) },
    return: { title: t('Return for changes'), confirm: t('Return'), note: 'required', desc: t('The requester can edit and resubmit. A reason is required.') },
    reject: { title: t('Reject request'), confirm: t('Reject'), note: 'required', desc: t('The requester can still edit and resubmit after a rejection. A reason is required.') },
  };

  return (
    <div className="fade-up">
      <Link to={r.canAct ? '/approvals' : '/requests'} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="size-4" /> {r.canAct ? t('Back to approvals') : t('Back to requests')}
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">{r.code ?? t('Draft')}</span>
            <StatusBadge status={r.status as Status} round={r.round} />
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{r.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{r.template_name ? loc({ name: r.template_name, name_vi: r.template_name_vi }) : t('Payment request')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {r.code && <a href={`/api/requests/${r.id}/pdf?lang=${lang}`} target="_blank" rel="noreferrer"><Button variant="secondary" icon={<FileDown className="size-4" />}>{t('Voucher PDF')}</Button></a>}
          {deletable && <Button variant="danger" onClick={remove} icon={<Trash2 className="size-4" />}>{t('Delete draft')}</Button>}
          {cancellable && !deletable && <Button variant="danger" onClick={cancel} icon={<Ban className="size-4" />}>{t('Cancel request')}</Button>}
          {editable && <Link to={`/requests/${r.id}/edit`}><Button icon={<Pencil className="size-4" />}>{r.status === 'draft' ? t('Edit') : t('Edit & resubmit')}</Button></Link>}
        </div>
      </div>

      {r.over_budget && ['pending', 'approved'].includes(r.status) && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl bg-red-50 p-4 ring-1 ring-red-200">
          <OctagonAlert className="mt-0.5 size-5 shrink-0 text-red-600" />
          <div className="text-sm"><p className="font-semibold text-red-900">{t('This request exceeds the monthly budget')}</p><p className="text-red-800">{t('Check the budget card on the right before approving.')}</p></div>
        </div>
      )}

      {r.canAct && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
          <span className="grid size-10 place-items-center rounded-xl bg-amber-500 text-white"><Clock3 className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-amber-950">{t('This request is waiting for your decision')}</p>
            {r.canAct.onBehalfOf && <p className="text-sm text-amber-800">{t('You are acting on a delegated approval.')}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" onClick={() => setAct('reject')} icon={<X className="size-4" />}>{t('Reject')}</Button>
            <Button variant="secondary" onClick={() => setAct('return')} icon={<RotateCcw className="size-4" />}>{t('Return')}</Button>
            <Button onClick={() => setAct('approve')} icon={<Check className="size-4" />}>{t('Approve')}</Button>
          </div>
        </div>
      )}

      {['returned', 'rejected'].includes(r.status) && lastIssue && (
        <div className={cx('mb-5 rounded-2xl p-4 ring-1', r.status === 'rejected' ? 'bg-red-50 ring-red-200' : 'bg-orange-50 ring-orange-200')}>
          <p className={cx('text-sm font-semibold', r.status === 'rejected' ? 'text-red-900' : 'text-orange-900')}>
            {(r.status === 'rejected' ? t('Rejected by {name}', { name: lastIssue.actor_name }) : t('Returned by {name}', { name: lastIssue.actor_name }))} · {fmtDateTime(lastIssue.created_at)}
          </p>
          <p className="mt-1 text-sm text-slate-700">{lastIssue.note || t('No note.')}</p>
          {mine && <p className="mt-1.5 text-xs text-slate-500">{t('You can edit as requested and resubmit to continue the process.')}</p>}
        </div>
      )}

      {r.status === 'approved' && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200">
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-navy-900">{t('Approved · waiting for accounting to pay')}</p>
            <p className="text-sm text-brand-800">{r.accountant_name ? t('Accountant: {name}', { name: r.accountant_name }) : t('Waiting for the accounting team to pick it up')}</p>
          </div>
          <AccountingActions req={r} onDone={reload} />
        </div>
      )}
      {r.status === 'paid' && (
        <div className="mb-5 flex items-center gap-3 rounded-2xl bg-emerald-50 p-4 ring-1 ring-emerald-200">
          <CheckCircle2 className="size-6 text-emerald-600" />
          <div className="text-sm">
            <p className="font-semibold text-emerald-900">{t('Paid on {date} · voucher {no}', { date: fmtDate(r.paid_at), no: r.voucher_no ?? '—' })}</p>
            <p className="text-emerald-800">{t('Paid by {name}', { name: r.paid_by_name ?? '—' })}{r.pay_note ? ` · ${r.pay_note}` : ''}</p>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          {visibleSteps.length > 0 && (
            <Card>
              <CardHeader title={t('Approval progress')} desc={t('Round {n}', { n: r.round })} />
              <ol className="flex flex-col gap-0 p-5 sm:flex-row">
                {visibleSteps.map((s: any, i: number) => {
                  const done = s.status === 'approved';
                  const bad = s.status === 'returned' || s.status === 'rejected';
                  const cur = s.status === 'pending';
                  return (
                    <li key={s.id} className="relative flex flex-1 gap-3 pb-5 last:pb-0 sm:flex-col sm:pb-0 sm:pr-3">
                      {i < visibleSteps.length - 1 && <span aria-hidden className="absolute left-[15px] top-9 h-[calc(100%-2rem)] w-0.5 bg-slate-200 sm:left-9 sm:top-[15px] sm:h-0.5 sm:w-[calc(100%-2.5rem)]" />}
                      <span className={cx('relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-white',
                        done ? 'bg-emerald-500 text-white' : bad ? 'bg-red-500 text-white' : cur ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-500')}>
                        {done ? <Check className="size-4" /> : bad ? <X className="size-4" /> : cur ? <Clock3 className="size-4" /> : <CircleDashed className="size-4" />}
                      </span>
                      <div className="min-w-0 text-sm sm:mt-3">
                        <p className="font-semibold">{t(APPROVER_LABEL[s.approver_type])}</p>
                        {s.acted_name ? (
                          <>
                            <p className="text-xs text-slate-600">{s.acted_name.replace(/\s*\(.*\)/, '')}</p>
                            {s.on_behalf_name && <p className="text-xs text-brand-700">{t('on behalf of {name}', { name: s.on_behalf_name.replace(/\s*\(.*\)/, '') })}</p>}
                            <p className="text-xs text-slate-400">{fmtDateTime(s.acted_at)}</p>
                            {s.note && <p className="mt-1 rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-600">{s.note}</p>}
                          </>
                        ) : (
                          <p className="text-xs text-slate-500">{s.approvers?.length ? s.approvers.map((n: string) => n.replace(/\s*\(.*\)/, '')).join(', ') : cur ? t('Awaiting decision') : t('Not started')}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </Card>
          )}

          <Card>
            <CardHeader title={t('Payment information')} />
            <dl className="grid gap-x-6 gap-y-4 p-5 text-sm sm:grid-cols-2">
              {[
                [t('Payee'), r.payee_name], [t('Bank'), r.payee_bank], [t('Account number'), r.payee_account],
                [t('Payment due date'), r.due_date ? fmtDate(r.due_date) : null],
                ...fieldRows.map((f: any) => [fieldLabel(f), f.type === 'checkbox' ? (r.form_data[f.key] ? t('Yes') : t('No')) : f.type === 'select' ? optionLabel(f, r.form_data[f.key]) : r.form_data[f.key]]),
              ].map(([k, v]: any) => (
                <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="mt-0.5 font-medium">{v || '—'}</dd></div>
              ))}
              {r.description && <div className="sm:col-span-2"><dt className="text-xs text-slate-500">{t('Notes')}</dt><dd className="mt-0.5 whitespace-pre-wrap">{r.description}</dd></div>}
            </dl>
          </Card>

          <Card>
            <CardHeader title={t('Expense details')} />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                  <tr><th className="px-5 py-2.5 font-semibold">{t('Category')}</th><th className="px-3 py-2.5 font-semibold">{t('Description')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Excl. VAT')}</th><th className="px-3 py-2.5 text-right font-semibold">VAT</th><th className="px-5 py-2.5 text-right font-semibold">{t('Total')}</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {r.lines.map((l: any) => (
                    <tr key={l.id}>
                      <td className="px-5 py-3 text-slate-600">{l.category_name ? loc({ name: l.category_name, name_vi: l.category_name_vi }) : '—'}</td>
                      <td className="px-3 py-3">{l.description}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular">{fmtMoney(l.amount)}</td>
                      <td className="px-3 py-3 text-right tabular text-slate-500">{Number(l.vat_rate)}%</td>
                      <td className="whitespace-nowrap px-5 py-3 text-right font-semibold tabular">{fmtMoney(Math.round(l.amount * (1 + Number(l.vat_rate) / 100)))}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200 bg-slate-50/50">
                    <td colSpan={2} className="px-5 py-3 text-xs text-slate-500">{t('Subtotal')}: {fmtMoney(subtotal)}</td>
                    <td colSpan={3} className="px-5 py-3 text-right text-base font-bold">{t('Total')}: <span className="text-mega tabular text-lg">{fmtMoney(r.total_amount)}</span></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader title={`${t('Attached documents')} (${r.attachments.length})`} />
            {!r.attachments.length ? <p className="p-5 text-sm text-slate-500">{t('No documents attached.')}</p> : (
              <ul className="divide-y divide-slate-100">
                {r.attachments.map((a: any) => (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                    <a href={`/api/attachments/${a.id}`} className="flex min-w-0 flex-1 items-center gap-3 text-sm font-medium hover:text-brand-700"><Download className="size-4 text-brand-600" /><span className="truncate">{a.filename}</span></a>
                    <span className="text-xs text-slate-500">{fmtSize(a.size)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-5">
            <p className="text-xs text-slate-500">{t('Total payment')}</p>
            <p className="text-mega mt-1 text-3xl font-bold tabular tracking-tight">{fmtMoney(r.total_amount)}</p>
            <p className="mt-1 text-xs italic text-slate-500">{lang === 'vi' ? vndWordsVi(r.total_amount) : vndWordsEn(r.total_amount)}</p>
            <dl className="mt-5 space-y-3.5 text-sm">
              {[
                [User2, t('Requester'), `${r.requester_name}${r.department_name ? ' · ' + loc({ name: r.department_name, name_vi: r.department_name_vi }) : ''}`],
                [Building2, t('Company'), loc({ name: r.company_name, name_vi: r.company_name_vi })],
                [UserCog, t('Accountant'), r.accountant_name ?? t('Waiting for branch accounting to assign')],
                [CalendarClock, t('Submitted'), r.submitted_at ? fmtDateTime(r.submitted_at) : t('Not submitted')],
              ].map(([Icon, k, v]: any) => (
                <div key={k} className="flex gap-3"><Icon className="mt-0.5 size-4 shrink-0 text-brand-600" /><div className="min-w-0"><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div></div>
              ))}
            </dl>
          </Card>

          {r.budget?.length > 0 && r.budget.some((b: any) => b.budget !== null) && (
            <Card>
              <CardHeader title={t('Budget')} desc={t('Department budget for the month of submission')} />
              <div className="space-y-4 p-5">
                {r.budget.filter((b: any) => b.budget !== null).map((b: any) => (
                  <div key={b.categoryId}>
                    <div className="mb-1 flex flex-wrap items-center justify-between gap-1 text-sm"><span className="font-semibold">{loc({ name: b.categoryName, name_vi: b.categoryNameVi })}</span><LevelChip level={levelOf(b.utilization)} pct={b.utilization} /></div>
                    <UsageBar used={b.projected} budget={b.budget} />
                    <p className="mt-1 text-xs tabular text-slate-500">{fmtCompact(b.projected)} / {fmtCompact(b.budget)} ₫ · {b.exceeded ? <b className="text-red-700">{t('Over by')} {fmtCompact(b.projected - b.budget)} ₫</b> : <b className="text-emerald-700">{t('Left')} {fmtCompact(b.budget - b.projected)} ₫</b>}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card>
            <CardHeader title={t('Processing history')} desc={t('Every step of this request')} />
            <ol className="relative px-5 py-4">
              <span aria-hidden className="absolute bottom-6 left-[27px] top-6 w-px bg-slate-200" />
              {[...r.events].reverse().map((e: any) => (
                <li key={e.id} className="relative flex gap-3.5 pb-5 last:pb-0">
                  <span className={cx('relative z-10 mt-1 size-3 shrink-0 rounded-full ring-4 ring-white', EVENT_TONE[e.action] ?? 'bg-slate-400')} />
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold">{t(EVENT_LABEL[e.action] ?? e.action)}{e.step ? <span className="ml-1.5 text-xs font-normal text-slate-500">{t('· step {n}', { n: e.step })}</span> : null}{e.round > 1 && <span className="ml-1.5 text-xs font-normal text-slate-500">{t('· attempt {n}', { n: e.round })}</span>}</p>
                    <p className="text-xs text-slate-500">{e.actor_name ?? t('System')} · {fmtDateTime(e.created_at)}</p>
                    {e.note && <p className="mt-1.5 rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-slate-700 ring-1 ring-slate-100">{e.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      {act && <PinModal open onClose={() => setAct(null)} title={actCfg[act].title} desc={actCfg[act].desc} confirmLabel={actCfg[act].confirm} danger={act === 'reject'} noteMode={actCfg[act].note} onConfirm={decide} />}
    </div>
  );
}
