import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useLoc, useT } from '../lib/i18n';
import { fmtAge, fmtDate, fmtMoney, useFetch } from '../lib/format';
import { Card, Empty, PageHeader, Spinner, cx } from '../components/ui';
import AccountingActions from '../components/AccountingActions';

type Tab = 'unassigned' | 'mine' | 'approved' | 'paid';

export default function Accounting() {
  const { companyId } = useAuth();
  const t = useT();
  const loc = useLoc();
  const [tab, setTab] = useState<Tab>('approved');
  const { data, loading, reload } = useFetch<{ items: any[]; counts: Record<Tab, number> }>(companyId ? `/api/accounting?companyId=${companyId}&tab=${tab}` : null);

  const tabs: { key: Tab; label: string }[] = [
    { key: 'approved', label: 'Ready to pay' },
    { key: 'unassigned', label: 'Unassigned' },
    { key: 'mine', label: 'Assigned to me' },
    { key: 'paid', label: 'Paid' },
  ];

  return (
    <div className="fade-up">
      <PageHeader title={t('Accounting')} desc={t('Approved requests ready for payment. Claim, assign and record payments.')} />
      <Card>
        <div className="flex gap-1 overflow-x-auto border-b border-slate-100 p-3" role="tablist">
          {tabs.map((x) => (
            <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
              className={cx('flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition', tab === x.key ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' : 'text-slate-600 hover:bg-slate-100')}>
              {t(x.label)}
              {data?.counts && <span className={cx('rounded-full px-1.5 text-[11px] font-bold', tab === x.key ? 'bg-brand-600 text-white' : 'bg-slate-200 text-slate-600')}>{data.counts[x.key]}</span>}
            </button>
          ))}
        </div>

        {loading ? <Spinner /> : !data?.items.length ? (
          <Empty icon={<Banknote className="size-6" />} title={t('Nothing here')} desc={t('No requests in this list.')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">{t('Request')}</th>
                  <th className="px-3 py-3 font-semibold">{t('Payee')}</th>
                  <th className="px-3 py-3 text-right font-semibold">{t('Amount')}</th>
                  <th className="px-3 py-3 font-semibold">{t('Accountant')}</th>
                  <th className="px-3 py-3 font-semibold">{tab === 'paid' ? t('Paid') : t('Approved')}</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((r) => (
                  <tr key={r.id} className="hover:bg-brand-50/30">
                    <td className="max-w-xs px-5 py-3.5">
                      <Link to={`/requests/${r.id}`} className="block truncate font-semibold hover:text-brand-700">{r.title}</Link>
                      <span className="font-mono text-xs text-slate-500">{r.code}</span>
                      <span className="ml-2 text-xs text-slate-400">{r.requester_name.replace(/\s*\(.*\)/, '')} · {loc({ name: r.department_name, name_vi: r.department_name_vi })}</span>
                    </td>
                    <td className="max-w-[14rem] px-3 py-3.5 text-slate-600"><span className="block truncate">{r.payee_name}</span><span className="block truncate text-xs text-slate-400">{[r.payee_bank, r.payee_account].filter(Boolean).join(' · ')}</span></td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-right font-semibold tabular">{fmtMoney(r.total_amount)}</td>
                    <td className="px-3 py-3.5">{r.accountant_name ? <span>{r.accountant_name.replace(/\s*\(.*\)/, '')}{r.accountant_preferred && <span className="ml-1 text-[10px] font-semibold text-brand-700">★</span>}</span> : <span className="rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">{t('Unassigned')}</span>}</td>
                    <td className="px-3 py-3.5 text-slate-500">{tab === 'paid' ? <>{fmtDate(r.paid_at)}<span className="block text-xs text-slate-400">{r.voucher_no}</span></> : <>{fmtDate(r.approved_at)}<span className="block text-xs text-slate-400">{fmtAge(r.approved_at)}</span></>}</td>
                    <td className="px-5 py-3.5 text-right">{tab !== 'paid' && <div className="flex justify-end"><AccountingActions compact req={{ id: r.id, company_id: companyId!, status: 'approved', accountant_id: r.accountant_id }} onDone={reload} /></div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
