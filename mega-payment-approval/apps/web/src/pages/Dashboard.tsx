import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Banknote, Clock3, Download, FileSpreadsheet, Gauge, Hourglass, OctagonAlert, Wallet } from 'lucide-react';
import { getLang, localeOf, useLang, useLoc, useT } from '../lib/i18n';
import { APPROVER_LABEL, fmtMoney, fmtNum, useFetch } from '../lib/format';
import { Button, Card, Empty, ErrorBox, PageHeader, Spinner, cx } from '../components/ui';
import { ChartCard, C, LevelChip, TipBox, UsageBar, fmtCompact, fmtHours, levelOf } from '../components/charts';
import { ReportFilters, useReportFilters } from '../components/ReportFilters';

const STATUS_COLOR: Record<string, string> = { paid: '#059669', approved: '#0e98a7', pending: '#d97706', returned: '#ea580c', rejected: '#dc2626', cancelled: '#94a3b8' };
const STATUS_LABEL: Record<string, string> = { paid: 'Paid', approved: 'Approved', pending: 'Pending approval', returned: 'Returned', rejected: 'Rejected', cancelled: 'Cancelled' };

const monthLabel = (m: string) => new Date(m).toLocaleDateString(localeOf(), { month: 'short', year: '2-digit', timeZone: 'UTC' });

export default function Dashboard() {
  const t = useT();
  const loc = useLoc();
  const { lang } = useLang();
  const f = useReportFilters();
  const { data: d, loading, error } = useFetch<any>(`/api/dashboard?${f.qs}`);

  const k = d?.kpi;
  const overPct = k && k.total_count ? (k.over_budget_count / k.total_count) : 0;
  const kpis = k ? [
    { label: 'Total spend (committed)', value: `${fmtCompact(Number(k.total_amount))} ₫`, full: fmtMoney(k.total_amount), sub: t('{n} requests', { n: k.total_count }), icon: Banknote, tone: 'bg-brand-50 text-brand-700' },
    { label: 'Paid', value: `${fmtCompact(Number(k.paid_amount))} ₫`, full: fmtMoney(k.paid_amount), sub: t('{n} requests', { n: k.paid_count }), icon: Wallet, tone: 'bg-emerald-50 text-emerald-700' },
    { label: 'Pending approval', value: `${fmtCompact(Number(k.pending_amount))} ₫`, full: fmtMoney(k.pending_amount), sub: t('{n} requests', { n: k.pending_count }), icon: Hourglass, tone: 'bg-amber-50 text-amber-700' },
    { label: 'Approved, awaiting payment', value: `${fmtCompact(Number(k.approved_amount))} ₫`, full: fmtMoney(k.approved_amount), sub: t('{n} requests', { n: k.approved_count }), icon: Clock3, tone: 'bg-sky-50 text-sky-700' },
    { label: 'Avg. time to approve', value: fmtHours(k.avg_hours_approve), sub: `${t('to pay')}: ${fmtHours(k.avg_hours_pay)}`, icon: Gauge, tone: 'bg-violet-50 text-violet-700' },
    { label: 'Over-budget requests', value: String(k.over_budget_count), sub: `${Math.round(overPct * 100)}% ${t('of requests')}`, icon: OctagonAlert, tone: k.over_budget_count ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-500' },
  ] : [];

  const monthly = (d?.monthly ?? []).map((m: any) => ({ label: monthLabel(m.month), actual: Number(m.actual), pending: Number(m.pending), budget: Number(m.budget) }));
  const cats = (d?.byCategory ?? []).slice(0, 8).map((c: any) => ({ name: loc(c), spend: Number(c.spend), budget: Number(c.budget) }));
  const order = ['dept_head', 'branch_director', 'chief_accountant'];
  const stages = [
    ...order.map((o) => { const s = (d?.processing.perStep ?? []).find((x: any) => x.approver_type === o); return s ? { key: o, label: t(APPROVER_LABEL[o]), avg: Number(s.avg_h), med: Number(s.median_h), n: s.n } : null; }).filter(Boolean),
    ...(k?.avg_hours_accounting != null ? [{ key: 'accounting', label: t('Accounting (approved → paid)'), avg: Number(k.avg_hours_accounting), med: null, n: k.paid_count }] : []),
  ] as { key: string; label: string; avg: number; med: number | null; n: number }[];
  const maxStage = Math.max(1, ...stages.map((s) => s.avg));
  const bucketLabels = ['< 4 h', '4–24 h', '1–3 ' + (lang === 'vi' ? 'ngày' : 'days'), '3–7 ' + (lang === 'vi' ? 'ngày' : 'days'), '> 7 ' + (lang === 'vi' ? 'ngày' : 'days')];
  const dist = bucketLabels.map((label, i) => ({ label, n: (d?.processing.distribution ?? []).find((x: any) => x.bucket === i)?.n ?? 0 }));
  const statusTotal = (d?.statusCounts ?? []).reduce((s: number, x: any) => s + x.n, 0);
  const exportUrl = (type: string, format = 'xlsx') => `/api/reports/export?${f.qs}&type=${type}&format=${format}&lang=${lang}`;

  return (
    <div className="fade-up">
      <PageHeader title={t('Executive dashboard')} desc={t('Spend, budgets and processing time across the selected scope')}
        actions={<>
          <a href={exportUrl('full')}><Button variant="secondary" icon={<FileSpreadsheet className="size-4" />}>{t('Export Excel')}</Button></a>
          <Link to="/reports"><Button variant="secondary" icon={<Download className="size-4" />}>{t('Reports')}</Button></Link>
        </>} />
      <ReportFilters f={f} />

      {error && <ErrorBox message={error} />}
      {loading && !d ? <Spinner /> : d && (
        <>
          {!k.total_count && <Card><Empty icon={<Banknote className="size-6" />} title={t('No requests in this period')} desc={t('Change the period, branch or department filter.')} /></Card>}
          <div className={cx('transition-opacity', loading && 'opacity-60')}>
            <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
              {kpis.map(({ label, value, sub, icon: Icon, tone, full }: any) => (
                <Card key={label} className="p-4">
                  <div className={cx('mb-2.5 grid size-9 place-items-center rounded-xl', tone)}><Icon className="size-[18px]" /></div>
                  <p className="text-[12px] leading-tight text-slate-500">{t(label)}</p>
                  <p className="mt-1 whitespace-nowrap text-xl font-bold tracking-tight tabular text-ink" title={full}>{value}</p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular">{sub}</p>
                </Card>
              ))}
            </div>

            <div className="mb-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
              <ChartCard title={t('Spend vs budget by month')} desc={t('Committed spend (approved + pending) against the monthly budget')}
                table={{ columns: [t('Month'), t('Actual'), t('Pending'), t('Budget')], rows: monthly.map((m: any) => [m.label, fmtNum(m.actual), fmtNum(m.pending), fmtNum(m.budget)]) }}>
                <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-sm" style={{ background: C.teal }} />{t('Actual (approved + paid)')}</span>
                  <span className="flex items-center gap-1.5"><i className="inline-block size-2.5 rounded-sm" style={{ background: C.tealSoft }} />{t('Pending approval')}</span>
                  <span className="flex items-center gap-1.5"><i className="inline-block h-0 w-4 border-t-[3px] border-dashed" style={{ borderColor: C.navy }} />{t('Budget')}</span>
                </div>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={monthly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke={C.grid} />
                      <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: C.grid }} tick={{ fill: C.axis, fontSize: 12 }} />
                      <YAxis tickLine={false} axisLine={false} width={52} tick={{ fill: C.axis, fontSize: 12 }} tickFormatter={fmtCompact} />
                      <Tooltip cursor={{ fill: 'rgba(14,152,167,.07)' }} content={({ active, payload, label }) => active && payload?.length ? (
                        <TipBox title={String(label)} rows={[
                          { label: t('Actual'), value: fmtMoney(payload[0]?.payload.actual), color: C.teal },
                          { label: t('Pending'), value: fmtMoney(payload[0]?.payload.pending), color: C.tealSoft },
                          { label: t('Budget'), value: fmtMoney(payload[0]?.payload.budget), color: C.navy, dashed: true },
                        ]} />) : null} />
                      <Bar dataKey="actual" stackId="s" fill={C.teal} maxBarSize={44} />
                      <Bar dataKey="pending" stackId="s" fill={C.tealSoft} radius={[4, 4, 0, 0]} maxBarSize={44} />
                      <Line dataKey="budget" type="monotone" stroke={C.navy} strokeWidth={2} strokeDasharray="6 4" dot={{ r: 3.5, fill: '#fff', stroke: C.navy, strokeWidth: 2 }} activeDot={{ r: 5 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>

              <ChartCard title={t('Status of requests')} desc={t('All requests submitted in the period')}
                table={{ columns: [t('Status'), t('Requests'), t('Amount')], rows: (d.statusCounts ?? []).map((s: any) => [t(STATUS_LABEL[s.status] ?? s.status), s.n, fmtNum(s.amount)]) }}>
                <div className="mb-4 flex h-3 overflow-hidden rounded-full" style={{ background: C.track }}>
                  {(d.statusCounts ?? []).map((s: any) => <div key={s.status} title={`${t(STATUS_LABEL[s.status])}: ${s.n}`} style={{ width: `${(s.n / (statusTotal || 1)) * 100}%`, background: STATUS_COLOR[s.status], marginRight: 2 }} />)}
                </div>
                <ul className="space-y-2">
                  {['paid', 'approved', 'pending', 'returned', 'rejected', 'cancelled'].map((st) => {
                    const row = (d.statusCounts ?? []).find((x: any) => x.status === st);
                    if (!row) return null;
                    return (
                      <li key={st} className="flex items-center gap-2.5 text-sm">
                        <span className="size-2.5 rounded-sm" style={{ background: STATUS_COLOR[st] }} />
                        <span className="flex-1 text-slate-700">{t(STATUS_LABEL[st])}</span>
                        <span className="font-semibold tabular">{row.n}</span>
                        <span className="w-12 text-right text-xs text-slate-500 tabular">{Math.round((row.n / (statusTotal || 1)) * 100)}%</span>
                      </li>
                    );
                  })}
                </ul>
              </ChartCard>
            </div>

            <div className="mb-5 grid gap-5 xl:grid-cols-2">
              <ChartCard title={t('Budget vs actual by department')} desc={t('Committed spend against the budget of the same period')}
                table={{ columns: [t('Department'), t('Spend'), t('Budget'), t('Used')], rows: (d.byDepartment ?? []).map((x: any) => [loc(x), fmtNum(x.spend), fmtNum(x.budget), Number(x.budget) ? `${Math.round((Number(x.budgeted_spend) / Number(x.budget)) * 100)}%` : '—']) }}>
                <ul className="space-y-3.5">
                  {(d.byDepartment ?? []).map((x: any) => {
                    const budget = Number(x.budget) || null;
                    const used = Number(x.budgeted_spend);
                    const u = budget ? used / budget : null;
                    return (
                      <li key={x.code}>
                        <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                          <span className="font-semibold text-ink">{loc(x)}</span>
                          <LevelChip level={levelOf(u)} pct={u} />
                        </div>
                        <UsageBar used={used} budget={budget} />
                        <div className="mt-1 flex justify-between text-xs text-slate-500 tabular"><span>{t('Spend')}: {fmtCompact(Number(x.spend))} ₫</span><span>{t('Budget')}: {budget ? `${fmtCompact(budget)} ₫` : '—'}</span></div>
                      </li>
                    );
                  })}
                </ul>
              </ChartCard>

              <ChartCard title={t('Spend by category')} desc={t('Top categories by committed spend')}
                table={{ columns: [t('Category'), t('Spend'), t('Budget')], rows: (d.byCategory ?? []).map((x: any) => [loc(x), fmtNum(x.spend), fmtNum(x.budget)]) }}>
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={cats} layout="vertical" margin={{ top: 4, right: 56, bottom: 0, left: 0 }}>
                      <CartesianGrid horizontal={false} stroke={C.grid} />
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} tick={{ fill: '#334155', fontSize: 12 }} />
                      <Tooltip cursor={{ fill: 'rgba(14,152,167,.07)' }} content={({ active, payload }) => active && payload?.length ? (
                        <TipBox title={payload[0].payload.name} rows={[{ label: t('Spend'), value: fmtMoney(payload[0].payload.spend) }, { label: t('Budget'), value: payload[0].payload.budget ? fmtMoney(payload[0].payload.budget) : '—' }]} />) : null} />
                      <Bar dataKey="spend" fill={C.teal} radius={[0, 4, 4, 0]} maxBarSize={22}>
                        <LabelList dataKey="spend" position="right" formatter={(v: any) => fmtCompact(Number(v))} style={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>

            <div className="mb-5 grid gap-5 xl:grid-cols-[1.1fr_1fr]">
              <ChartCard title={t('Processing time by stage')} desc={t('Average time each stage holds a request (median shown as a tick)')}
                table={{ columns: [t('Stage'), t('Average'), t('Median'), t('Decisions')], rows: stages.map((s) => [s.label, fmtHours(s.avg), s.med != null ? fmtHours(s.med) : '—', s.n]) }}>
                <ul className="space-y-4">
                  {stages.map((s) => (
                    <li key={s.key}>
                      <div className="mb-1 flex items-baseline justify-between text-sm"><span className="font-medium text-slate-700">{s.label}</span><span className="font-bold tabular text-ink">{fmtHours(s.avg)}</span></div>
                      <div className="relative h-3 rounded-full" style={{ background: C.track }}>
                        <div className="h-full rounded-full" style={{ width: `${(s.avg / maxStage) * 100}%`, background: s.key === 'accounting' ? C.navy : C.teal }} />
                        {s.med != null && <div title={`${t('Median')}: ${fmtHours(s.med)}`} className="absolute -top-0.5 h-4 w-0.5 bg-slate-800" style={{ left: `${(s.med / maxStage) * 100}%` }} />}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">{t('{n} decisions', { n: s.n })}{s.med != null ? ` · ${t('median')} ${fmtHours(s.med)}` : ''}</p>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {t('End to end')}: <b>{fmtHours(k.avg_hours_approve)}</b> {t('to full approval')} · <b>{fmtHours(k.avg_hours_pay)}</b> {t('to payment')}
                </p>
              </ChartCard>

              <ChartCard title={t('Time to full approval')} desc={t('How long requests take from submission to final approval')}
                table={{ columns: [t('Duration'), t('Requests')], rows: dist.map((x) => [x.label, x.n]) }}>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dist} margin={{ top: 18, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid vertical={false} stroke={C.grid} />
                      <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: C.grid }} tick={{ fill: C.axis, fontSize: 12 }} />
                      <YAxis tickLine={false} axisLine={false} width={36} allowDecimals={false} tick={{ fill: C.axis, fontSize: 12 }} />
                      <Tooltip cursor={{ fill: 'rgba(14,152,167,.07)' }} content={({ active, payload }) => active && payload?.length ? <TipBox title={payload[0].payload.label} rows={[{ label: t('Requests'), value: String(payload[0].payload.n) }]} /> : null} />
                      <Bar dataKey="n" fill={C.teal} radius={[4, 4, 0, 0]} maxBarSize={56}><LabelList dataKey="n" position="top" style={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} /></Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ChartCard>
            </div>

            <div className="mb-5 grid gap-5 xl:grid-cols-2">
              <Card>
                <div className="border-b border-slate-100 px-5 py-4"><h3 className="text-[15px] font-semibold">{t('Requests waiting the longest')}</h3><p className="text-[13px] text-slate-500">{t('Pending requests, oldest first')}</p></div>
                {!d.processing.stuck.length ? <p className="p-5 text-sm text-slate-500">{t('Nothing is waiting.')}</p> : (
                  <ul className="divide-y divide-slate-100">
                    {d.processing.stuck.map((s: any) => (
                      <li key={s.id}>
                        <Link to={`/requests/${s.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-brand-50/40">
                          <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{s.title}</p><p className="truncate text-xs text-slate-500">{s.code} · {t(APPROVER_LABEL[s.approver_type])}</p></div>
                          <span className="hidden text-sm tabular text-slate-600 sm:block">{fmtMoney(s.total_amount)}</span>
                          <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold tabular', s.waiting_h >= 48 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600')}>
                            {s.waiting_h >= 48 && <AlertTriangle className="size-3.5" />}{fmtHours(s.waiting_h)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card>
                <div className="border-b border-slate-100 px-5 py-4"><h3 className="text-[15px] font-semibold">{t('Slowest approvers')}</h3><p className="text-[13px] text-slate-500">{t('Average time to decide (3+ decisions)')}</p></div>
                {!d.processing.slowest.length ? <p className="p-5 text-sm text-slate-500">{t('Not enough data yet.')}</p> : (
                  <ul className="divide-y divide-slate-100">
                    {d.processing.slowest.map((a: any, i: number) => (
                      <li key={a.id} className="flex items-center gap-3 px-5 py-3">
                        <span className="grid size-7 place-items-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">{i + 1}</span>
                        <p className="min-w-0 flex-1 truncate text-sm font-medium">{a.full_name.replace(/\s*\(.*\)/, '')}</p>
                        <span className="text-xs text-slate-500">{t('{n} decisions', { n: a.n })}</span>
                        <span className="w-20 text-right text-sm font-bold tabular">{fmtHours(a.avg_h)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <div className={cx('mb-5 grid gap-5', d.byCompany.length ? 'xl:grid-cols-2' : '')}>
              {d.byCompany.length > 0 && (
                <ChartCard title={t('Spend by branch')} desc={t('Committed spend per branch')}
                  table={{ columns: [t('Branch'), t('Requests'), t('Spend')], rows: d.byCompany.map((c: any) => [c.code, c.n, fmtNum(c.spend)]) }}>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d.byCompany.map((c: any) => ({ name: c.code, spend: Number(c.spend), n: c.n }))} margin={{ top: 18, right: 8, bottom: 0, left: 0 }}>
                        <CartesianGrid vertical={false} stroke={C.grid} />
                        <XAxis dataKey="name" tickLine={false} axisLine={{ stroke: C.grid }} tick={{ fill: C.axis, fontSize: 12 }} />
                        <YAxis tickLine={false} axisLine={false} width={52} tick={{ fill: C.axis, fontSize: 12 }} tickFormatter={fmtCompact} />
                        <Tooltip cursor={{ fill: 'rgba(14,152,167,.07)' }} content={({ active, payload }) => active && payload?.length ? <TipBox title={payload[0].payload.name} rows={[{ label: t('Spend'), value: fmtMoney(payload[0].payload.spend) }, { label: t('Requests'), value: String(payload[0].payload.n) }]} /> : null} />
                        <Bar dataKey="spend" fill={C.teal} radius={[4, 4, 0, 0]} maxBarSize={56}><LabelList dataKey="spend" position="top" formatter={(v: any) => fmtCompact(Number(v))} style={{ fill: '#334155', fontSize: 12, fontWeight: 600 }} /></Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              )}

              <Card>
                <div className="border-b border-slate-100 px-5 py-4"><h3 className="text-[15px] font-semibold">{t('Biggest budget overruns')}</h3><p className="text-[13px] text-slate-500">{t('Department × category × month where spend exceeded the budget')}</p></div>
                {!d.overBudget.length ? <p className="p-5 text-sm text-slate-500">{t('No budget overruns in this period.')}</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-2.5 font-semibold">{t('Line')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Budget')}</th><th className="px-3 py-2.5 text-right font-semibold">{t('Spend')}</th><th className="px-5 py-2.5 text-right font-semibold">{t('Over by')}</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {d.overBudget.map((o: any, i: number) => (
                          <tr key={i}>
                            <td className="px-5 py-2.5"><p className="font-medium">{loc({ name: o.category_name, name_vi: o.category_name_vi })}</p><p className="text-xs text-slate-500">{o.company_code} · {loc({ name: o.department_name, name_vi: o.department_name_vi })} · {monthLabel(o.month)}</p></td>
                            <td className="px-3 py-2.5 text-right tabular text-slate-600">{fmtCompact(Number(o.budget))}</td>
                            <td className="px-3 py-2.5 text-right tabular">{fmtCompact(Number(o.spend))}</td>
                            <td className="px-5 py-2.5 text-right font-bold tabular text-red-700">+{fmtCompact(Number(o.over))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

void getLang;
