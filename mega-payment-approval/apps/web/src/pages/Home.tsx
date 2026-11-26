import { Link } from 'react-router-dom';
import { ArrowRight, Banknote, ClipboardCheck, Clock3, FilePlus2, FileText, RotateCcw, Wallet } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useLoc, useT } from '../lib/i18n';
import { fmtDateTime, fmtMoney, useFetch, type Status } from '../lib/format';
import { Button, Card, CardHeader, Empty, Spinner, StatusBadge } from '../components/ui';

interface Row { status: Status; n: number; amount: number }
interface ListRes { items: any[]; total: number }

export default function Home() {
  const { me, companyId, company, isAccounting } = useAuth();
  const t = useT();
  const loc = useLoc();
  const sum = useFetch<Row[]>(companyId ? `/api/requests/summary?companyId=${companyId}` : null);
  const recent = useFetch<ListRes>(companyId ? `/api/requests?companyId=${companyId}&scope=mine&limit=6` : null);
  const todo = useFetch<{ count: number }>(companyId ? `/api/approvals/count?companyId=${companyId}` : null);
  const acct = useFetch<{ counts: { unassigned: number; approved: number } }>(companyId && isAccounting ? `/api/accounting?companyId=${companyId}&tab=approved` : null);

  const get = (...s: Status[]) => (sum.data ?? []).filter((r) => s.includes(r.status)).reduce((a, r) => ({ n: a.n + r.n, amount: a.amount + r.amount }), { n: 0, amount: 0 });
  const cards = [
    { label: 'Pending approval', ...get('pending'), icon: Clock3, tone: 'bg-amber-50 text-amber-700' },
    { label: 'Need changes', ...get('returned', 'rejected'), icon: RotateCcw, tone: 'bg-orange-50 text-orange-700' },
    { label: 'Approved / paid', ...get('approved', 'paid'), icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Drafts', ...get('draft'), icon: FileText, tone: 'bg-slate-100 text-slate-600' },
  ];

  return (
    <div className="fade-up">
      <div className="bg-mega relative mb-6 overflow-hidden rounded-2xl p-6 text-white shadow-card sm:p-8">
        <div aria-hidden className="absolute -right-10 -top-16 size-64 rounded-full bg-white/10" />
        <div aria-hidden className="absolute -bottom-20 right-32 h-40 w-72 rotate-[-10deg] rounded-[50%] bg-white/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-white/75">{t('Welcome back,')}</p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight sm:text-3xl">{me?.fullName.replace(/\s*\(.*\)/, '')}</h1>
            <p className="mt-1.5 text-sm text-white/80">{company ? loc(company) : ''}</p>
          </div>
          <Link to="/requests/new">
            <Button variant="secondary" icon={<FilePlus2 className="size-4" />} className="!h-11 !bg-white !text-navy-800 shadow-lg">{t('New payment request')}</Button>
          </Link>
        </div>
      </div>

      {!!todo.data?.count && (
        <Link to="/approvals" className="mb-3 flex items-center gap-4 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200 transition hover:bg-amber-100/70">
          <span className="grid size-11 place-items-center rounded-xl bg-amber-500 text-white"><ClipboardCheck className="size-5" /></span>
          <div className="flex-1">
            <p className="font-semibold text-amber-950">{t('{n} requests are waiting for your approval', { n: todo.data.count })}</p>
            <p className="text-sm text-amber-800">{t('Review and approve them in one go with your PIN.')}</p>
          </div>
          <ArrowRight className="size-5 text-amber-700" />
        </Link>
      )}
      {!!acct.data?.counts.approved && (
        <Link to="/accounting" className="mb-3 flex items-center gap-4 rounded-2xl bg-brand-50 p-4 ring-1 ring-brand-200 transition hover:bg-brand-100/70">
          <span className="grid size-11 place-items-center rounded-xl bg-brand-600 text-white"><Banknote className="size-5" /></span>
          <div className="flex-1">
            <p className="font-semibold text-navy-900">{t('{n} approved requests are ready for payment', { n: acct.data.counts.approved })}</p>
            <p className="text-sm text-brand-800">{t('{n} not yet assigned to an accountant', { n: acct.data.counts.unassigned })}</p>
          </div>
          <ArrowRight className="size-5 text-brand-700" />
        </Link>
      )}

      <div className="mb-6 mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ label, n, amount, icon: Icon, tone }) => (
          <Card key={label} className="p-4 sm:p-5">
            <div className={`mb-3 grid size-10 place-items-center rounded-xl ${tone}`}><Icon className="size-5" /></div>
            <p className="text-[13px] text-slate-500">{t(label)}</p>
            <p className="mt-0.5 text-3xl font-bold tabular tracking-tight text-ink">{n}</p>
            <p className="mt-0.5 text-xs text-slate-500 tabular">{fmtMoney(amount)}</p>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader title={t('Recent requests')} desc={t('The payment requests you created most recently')}
          action={<Link to="/requests" className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-brand-700 hover:underline">{t('View all')} <ArrowRight className="size-4" /></Link>} />
        {recent.loading ? <Spinner /> : !recent.data?.items.length ? (
          <Empty icon={<FileText className="size-6" />} title={t('No requests yet')} desc={t('Create your first payment request.')} action={<Link to="/requests/new"><Button>{t('New request')}</Button></Link>} />
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.data.items.map((r) => (
              <li key={r.id}>
                <Link to={`/requests/${r.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-brand-50/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{r.title}</p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{r.code ?? t('No code yet')} · {fmtDateTime(r.updated_at)}</p>
                  </div>
                  <p className="hidden text-sm font-semibold tabular sm:block">{fmtMoney(r.total_amount)}</p>
                  <StatusBadge status={r.status} round={r.round} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
