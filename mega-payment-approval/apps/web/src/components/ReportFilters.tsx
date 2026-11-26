import { useMemo, useState } from 'react';
import { Building2, CalendarRange, Layers } from 'lucide-react';
import { useLoc, useT } from '../lib/i18n';
import { useFetch } from '../lib/format';
import { cx } from './ui';

type Preset = 'm0' | 'm3' | 'm6' | 'ytd' | 'custom';
const iso = (d: Date) => d.toISOString().slice(0, 10);
const first = (back: number) => { const n = new Date(); return iso(new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() - back, 1))); };

export function rangeOf(p: Preset, custom: { from: string; to: string }) {
  const today = iso(new Date());
  if (p === 'm0') return { from: first(0), to: today };
  if (p === 'm3') return { from: first(2), to: today };
  if (p === 'm6') return { from: first(5), to: today };
  if (p === 'ytd') return { from: `${new Date().getUTCFullYear()}-01-01`, to: today };
  return custom;
}

export interface ReportOptions { companies: any[]; departments: any[] }

/** Company / period / department filters shared by Dashboard and Reports. */
export function useReportFilters() {
  const opts = useFetch<ReportOptions>('/api/reports/options');
  const [company, setCompany] = useState('all');
  const [preset, setPreset] = useState<Preset>('m6');
  const [custom, setCustom] = useState({ from: first(5), to: iso(new Date()) });
  const [dept, setDept] = useState('');
  const range = rangeOf(preset, custom);
  const qs = useMemo(() => {
    const p = new URLSearchParams({ companyId: company, from: range.from, to: range.to });
    if (dept) p.set('departmentCode', dept);
    return p.toString();
  }, [company, range.from, range.to, dept]);
  return { opts: opts.data, company, setCompany, preset, setPreset, custom, setCustom, dept, setDept, range, qs };
}

export function ReportFilters({ f }: { f: ReturnType<typeof useReportFilters> }) {
  const t = useT();
  const loc = useLoc();
  const presets: [Preset, string][] = [['m0', 'This month'], ['m3', 'Last 3 months'], ['m6', 'Last 6 months'], ['ytd', 'Year to date'], ['custom', 'Custom']];
  const sel = 'h-9 rounded-lg bg-white pl-8 pr-6 text-sm font-medium ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500';
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2.5">
      <div className="relative">
        <Building2 className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-brand-600" />
        <select aria-label={t('Company')} value={f.company} onChange={(e) => f.setCompany(e.target.value)} className={sel}>
          {(f.opts?.companies.length ?? 0) > 1 && <option value="all">{t('All branches')}</option>}
          {f.opts?.companies.map((c) => <option key={c.id} value={c.id}>{loc(c)}</option>)}
        </select>
      </div>
      <div className="relative">
        <Layers className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-brand-600" />
        <select aria-label={t('Department')} value={f.dept} onChange={(e) => f.setDept(e.target.value)} className={sel}>
          <option value="">{t('All departments')}</option>
          {f.opts?.departments.map((d) => <option key={d.code} value={d.code}>{loc(d)}</option>)}
        </select>
      </div>
      <div className="flex items-center gap-1 rounded-lg bg-white p-0.5 ring-1 ring-slate-200" role="group" aria-label={t('Period')}>
        <CalendarRange className="ml-2 size-4 text-brand-600" />
        {presets.map(([k, l]) => (
          <button key={k} onClick={() => f.setPreset(k)} aria-pressed={f.preset === k}
            className={cx('rounded-md px-2.5 py-1.5 text-xs font-semibold transition', f.preset === k ? 'bg-mega text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100')}>{t(l)}</button>
        ))}
      </div>
      {f.preset === 'custom' && (
        <div className="flex items-center gap-1.5 text-sm">
          <input type="date" aria-label={t('From')} value={f.custom.from} max={f.custom.to} onChange={(e) => f.setCustom({ ...f.custom, from: e.target.value })} className="h-9 rounded-lg bg-white px-2 ring-1 ring-slate-200" />
          <span className="text-slate-400">→</span>
          <input type="date" aria-label={t('To')} value={f.custom.to} min={f.custom.from} onChange={(e) => f.setCustom({ ...f.custom, to: e.target.value })} className="h-9 rounded-lg bg-white px-2 ring-1 ring-slate-200" />
        </div>
      )}
    </div>
  );
}
