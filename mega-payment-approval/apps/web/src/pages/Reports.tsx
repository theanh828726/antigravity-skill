import { Link } from 'react-router-dom';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import { useLang, useLoc, useT } from '../lib/i18n';
import { fmtDate, fmtMoney, useFetch, type Status } from '../lib/format';
import { Button, Card, Empty, ErrorBox, PageHeader, Spinner, StatusBadge } from '../components/ui';
import { LevelChip, UsageBar, fmtHours, levelOf } from '../components/charts';
import { ReportFilters, useReportFilters } from '../components/ReportFilters';

export default function Reports() {
  const t = useT();
  const loc = useLoc();
  const { lang } = useLang();
  const f = useReportFilters();
  const sum = useFetch<{ filters: any; rows: any[] }>(`/api/reports/summary?${f.qs}`);
  const det = useFetch<{ filters: any; rows: any[] }>(`/api/reports/detail?${f.qs}`);
  const url = (type: string, format: string) => `/api/reports/export?${f.qs}&type=${type}&format=${format}&lang=${lang}`;

  const rows = sum.data?.rows ?? [];
  const multi = (sum.data?.filters.companyIds.length ?? 0) > 1;
  const tot = rows.reduce((a, r) => ({ budget: a.budget + Number(r.budget), actual: a.actual + Number(r.actual), pending: a.pending + Number(r.pending) }), { budget: 0, actual: 0, pending: 0 });

  const exports: [string, string, string, string][] = [
    ['Excel · full report', 'Budget vs actual + all requests', 'full', 'xlsx'],
    ['Excel · budget vs actual', 'By department and category', 'summary', 'xlsx'],
    ['Excel · request list', 'One row per request with timings', 'detail', 'xlsx'],
    ['CSV · request list', 'For import into other systems', 'detail', 'csv'],
  ];

  return (
    <div className="fade-up">
      <PageHeader title={t('Reports')} desc={t('Export all departments or a single one. Use the filters, then download.')}
        actions={<Button variant="secondary" onClick={() => window.print()} icon={<Printer className="size-4" />}>{t('Print / Save as PDF')}</Button>} />
      <div className="no-print"><ReportFilters f={f} /></div>

      <div className="no-print mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {exports.map(([title, desc, type, format]) => (
          <a key={title} href={url(type, format)} className="group flex items-start gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5 transition hover:ring-brand-300">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 transition group-hover:bg-mega group-hover:text-white">{format === 'csv' ? <FileText className="size-5" /> : <FileSpreadsheet className="size-5" />}</span>
            <span><span className="block text-sm font-semibold">{t(title)}</span><span className="block text-xs text-slate-500">{t(desc)}</span></span>
          </a>
        ))}
      </div>

      <Card className="mb-5">
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-[15px] font-semibold">{t('Budget vs actual')}</h2><p className="text-[13px] text-slate-500">{f.range.from} → {f.range.to}</p></div>
        {sum.loading ? <Spinner /> : sum.error ? <div className="p-5"><ErrorBox message={sum.error} /></div> : !rows.length ? <Empty icon={<FileText className="size-6" />} title={t('No data for this selection')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
                {multi && <th className="px-5 py-2.5 font-semibold">{t('Branch')}</th>}<th className="px-5 py-2.5 font-semibold">{t('Department')}</th><th className="px-3 py-2.5 font-semibold">{t('Category')}</th>
                <th className="px-3 py-2.5 text-right font-semibold">{t('Budget')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Actual')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Pending')}</th><th className="w-56 px-3 py-2.5 font-semibold">{t('Used')}</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, i) => {
                  const used = Number(r.actual) + Number(r.pending);
                  const u = Number(r.budget) ? used / Number(r.budget) : null;
                  return (
                    <tr key={i} className="hover:bg-brand-50/30">
                      {multi && <td className="px-5 py-2.5 font-mono text-xs text-slate-500">{r.company_code}</td>}
                      <td className="px-5 py-2.5 font-medium">{loc({ name: r.department_name, name_vi: r.department_name_vi })}</td>
                      <td className="px-3 py-2.5 text-slate-600">{loc({ name: r.category_name, name_vi: r.category_name_vi })}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular">{fmtMoney(r.budget)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular">{fmtMoney(r.actual)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right tabular text-amber-700">{fmtMoney(r.pending)}</td>
                      <td className="px-3 py-2.5"><div className="flex items-center gap-2"><UsageBar className="w-24" used={used} budget={Number(r.budget) || null} /><LevelChip level={levelOf(u)} pct={u} /></div></td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot><tr className="border-t-2 border-slate-300 bg-slate-50 font-bold">
                <td className="px-5 py-3" colSpan={multi ? 3 : 2}>{t('Total')}</td>
                <td className="whitespace-nowrap px-3 py-3 text-right tabular">{fmtMoney(tot.budget)}</td><td className="whitespace-nowrap px-3 py-3 text-right tabular">{fmtMoney(tot.actual)}</td><td className="whitespace-nowrap px-3 py-3 text-right tabular text-amber-700">{fmtMoney(tot.pending)}</td><td />
              </tr></tfoot>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <div className="border-b border-slate-100 px-5 py-4"><h2 className="text-[15px] font-semibold">{t('Requests')}</h2><p className="text-[13px] text-slate-500">{t('Latest 200 requests shown. Export for the complete list.')}</p></div>
        {det.loading ? <Spinner /> : !det.data?.rows.length ? <Empty icon={<FileText className="size-6" />} title={t('No data for this selection')} /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr>
                <th className="px-5 py-2.5 font-semibold">{t('Code')}</th><th className="px-3 py-2.5 font-semibold">{t('Description')}</th><th className="px-3 py-2.5 font-semibold">{t('Department')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Amount')}</th>
                <th className="px-3 py-2.5 font-semibold">{t('Status')}</th><th className="px-3 py-2.5 font-semibold">{t('Submitted')}</th><th className="px-5 py-2.5 text-right font-semibold">{t('To approve')}</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {det.data.rows.map((r) => (
                  <tr key={r.id} className="hover:bg-brand-50/30">
                    <td className="px-5 py-2.5 font-mono text-xs text-slate-600">{r.code}</td>
                    <td className="max-w-xs px-3 py-2.5"><Link to={`/requests/${r.id}`} className="block truncate font-medium hover:text-brand-700">{r.title}</Link><span className="text-xs text-slate-400">{r.requester_name.replace(/\s*\(.*\)/, '')}</span></td>
                    <td className="px-3 py-2.5 text-slate-600">{r.department_name ? loc({ name: r.department_name, name_vi: r.department_name_vi }) : '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular">{fmtMoney(r.total_amount)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={r.status as Status} />{r.over_budget && <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-red-700">{t('Over budget')}</span>}</td>
                    <td className="px-3 py-2.5 text-slate-500">{fmtDate(r.submitted_at)}</td>
                    <td className="px-5 py-2.5 text-right tabular text-slate-600">{r.hours_to_approve != null ? fmtHours(Number(r.hours_to_approve)) : '—'}</td>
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
