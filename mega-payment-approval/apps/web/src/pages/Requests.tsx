import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, FileText, Search } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useLoc, useT } from '../lib/i18n';
import { fmtDate, fmtMoney, useFetch, type Status } from '../lib/format';
import { Button, Card, Empty, Input, PageHeader, Spinner, StatusBadge, cx } from '../components/ui';

const TABS: { key: string; label: string; status?: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending approval', status: 'pending' },
  { key: 'fix', label: 'Need changes', status: 'returned,rejected' },
  { key: 'done', label: 'Approved / paid', status: 'approved,paid' },
  { key: 'draft', label: 'Drafts', status: 'draft' },
];

export default function Requests() {
  const { companyId, isViewer } = useAuth();
  const t = useT();
  const loc = useLoc();
  const [tab, setTab] = useState('all');
  const [scope, setScope] = useState<'mine' | 'company'>('mine');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const tb = TABS.find((x) => x.key === tab)!;

  const qs = new URLSearchParams({ companyId: String(companyId ?? ''), scope, limit: '100' });
  if (tb.status) qs.set('status', tb.status);
  if (search) qs.set('q', search);
  const { data, loading } = useFetch<{ items: any[]; total: number }>(companyId ? `/api/requests?${qs}` : null);

  return (
    <div className="fade-up">
      <PageHeader
        title={scope === 'mine' ? t('My requests') : t('All requests of the company')}
        desc={t('Track the status of payment requests')}
        actions={<Link to="/requests/new"><Button icon={<FilePlus2 className="size-4" />}>{t('New request')}</Button></Link>}
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <div className="flex gap-1 overflow-x-auto" role="tablist">
            {TABS.map((x) => (
              <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
                className={cx('whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition',
                  tab === x.key ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'text-slate-600 hover:bg-slate-100')}>
                {t(x.label)}
              </button>
            ))}
          </div>
          <form className="ml-auto flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); setSearch(q.trim()); }}>
            {isViewer && (
              <select value={scope} onChange={(e) => setScope(e.target.value as any)} aria-label={t('Scope')} className="h-10 rounded-xl bg-white px-3 text-sm ring-1 ring-slate-200">
                <option value="mine">{t('My requests')}</option>
                <option value="company">{t('Whole company')}</option>
              </select>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search code, title, payee…')} className="w-56 pl-9" aria-label={t('Search')} />
            </div>
          </form>
        </div>

        {loading ? <Spinner /> : !data?.items.length ? (
          <Empty icon={<FileText className="size-6" />} title={t('No matching requests')} desc={t('Try another filter or create a new request.')} />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3 font-semibold">{t('Code')}</th>
                    <th className="px-3 py-3 font-semibold">{t('Description')}</th>
                    {scope === 'company' && <th className="px-3 py-3 font-semibold">{t('Requester')}</th>}
                    <th className="px-3 py-3 text-right font-semibold">{t('Amount')}</th>
                    <th className="px-3 py-3 font-semibold">{t('Status')}</th>
                    <th className="px-5 py-3 font-semibold">{t('Updated')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((r) => (
                    <tr key={r.id} className="transition hover:bg-brand-50/40">
                      <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{r.code ?? <span className="text-slate-400">{t('Draft')}</span>}</td>
                      <td className="max-w-xs px-3 py-3.5">
                        <Link to={`/requests/${r.id}`} className="block truncate font-semibold text-ink hover:text-brand-700">{r.title}</Link>
                        <span className="block truncate text-xs text-slate-500">{r.payee_name}</span>
                      </td>
                      {scope === 'company' && <td className="px-3 py-3.5 text-slate-600">{r.requester_name}<span className="block text-xs text-slate-400">{loc({ name: r.department_name, name_vi: r.department_name_vi })}</span></td>}
                      <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold tabular">{fmtMoney(r.total_amount)}</td>
                      <td className="px-3 py-3.5"><StatusBadge status={r.status as Status} round={r.round} /></td>
                      <td className="px-5 py-3.5 text-slate-500">{fmtDate(r.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="divide-y divide-slate-100 md:hidden">
              {data.items.map((r) => (
                <li key={r.id}>
                  <Link to={`/requests/${r.id}`} className="block px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold">{r.title}</p>
                      <StatusBadge status={r.status as Status} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{r.code ?? t('Draft')} · {fmtDate(r.updated_at)}</p>
                    <p className="mt-1 text-sm font-semibold tabular">{fmtMoney(r.total_amount)}</p>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{t('{n} requests', { n: data.total })}</p>
          </>
        )}
      </Card>
    </div>
  );
}
