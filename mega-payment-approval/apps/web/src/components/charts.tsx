import { useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, OctagonAlert, Table2, BarChart3 } from 'lucide-react';
import { getLang } from '../lib/i18n';
import { useT } from '../lib/i18n';
import { cx } from './ui';

// Brand-derived chart colours (single-hue teal for magnitude, navy for the reference/budget line).
export const C = {
  teal: '#0e98a7', tealSoft: '#a8e0e5', navy: '#1f3a78', grid: '#e6edf1', axis: '#64748b',
  good: '#059669', warn: '#b45309', bad: '#dc2626', track: '#e8f1f3',
};

export function fmtCompact(n: number) {
  const vi = getLang() === 'vi';
  const a = Math.abs(n);
  const f = (v: number, d = 1) => (vi ? v.toFixed(d).replace('.', ',') : v.toFixed(d)).replace(/[.,]0$/, '');
  if (a >= 1e9) return `${f(n / 1e9)}${vi ? ' tỷ' : 'B'}`;
  if (a >= 1e6) return `${f(n / 1e6, a >= 1e8 ? 0 : 1)}${vi ? ' tr' : 'M'}`;
  if (a >= 1e3) return `${f(n / 1e3, 0)}${vi ? 'k' : 'K'}`;
  return String(Math.round(n));
}

/** 11.2 h / 2.3 days */
export function fmtHours(h: number | null | undefined) {
  if (h === null || h === undefined || Number.isNaN(Number(h))) return '—';
  const v = Number(h);
  const vi = getLang() === 'vi';
  const num = (x: number) => (vi ? x.toFixed(1).replace('.', ',') : x.toFixed(1));
  if (v >= 48) return `${num(v / 24)} ${vi ? 'ngày' : 'days'}`;
  return `${num(v)} ${vi ? 'giờ' : 'h'}`;
}

export type Level = 'good' | 'warn' | 'bad' | 'none';
export const levelOf = (u: number | null): Level => (u === null ? 'none' : u > 1 ? 'bad' : u >= 0.8 ? 'warn' : 'good');
export const LEVEL_COLOR: Record<Level, string> = { good: C.good, warn: '#d97706', bad: C.bad, none: C.tealSoft };

/** Status chip: always icon + text, never colour alone. */
export function LevelChip({ level, pct }: { level: Level; pct?: number | null }) {
  const t = useT();
  if (level === 'none') return <span className="text-xs text-slate-400">{t('No budget')}</span>;
  const cfg = {
    good: { Icon: CheckCircle2, cls: 'bg-emerald-50 text-emerald-700', label: t('Within budget') },
    warn: { Icon: AlertTriangle, cls: 'bg-amber-50 text-amber-800', label: t('Near limit') },
    bad: { Icon: OctagonAlert, cls: 'bg-red-50 text-red-700', label: t('Over budget') },
  }[level];
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold', cfg.cls)}>
      <cfg.Icon className="size-3.5" /> {pct !== undefined && pct !== null ? `${pct > 9.99 ? '>999' : Math.round(pct * 100)}% · ` : ''}{cfg.label}
    </span>
  );
}

/** Horizontal progress bar with an overflow marker at 100% */
export function UsageBar({ used, budget, className }: { used: number; budget: number | null; className?: string }) {
  const u = budget ? used / budget : null;
  const lvl = levelOf(u);
  const w = u === null ? 0 : Math.min(u, 1) * 100;
  return (
    <div className={cx('relative h-2.5 w-full overflow-hidden rounded-full', className)} style={{ background: C.track }} role="img" aria-label={u === null ? 'no budget' : `${Math.round(u * 100)}%`}>
      <div className="h-full rounded-full transition-all" style={{ width: `${w}%`, background: LEVEL_COLOR[lvl] }} />
      {u !== null && u > 1 && <div className="absolute inset-y-0 right-0 w-1 bg-red-700" />}
    </div>
  );
}

/** Chart card: title, optional filters/actions, chart/table toggle (accessible data view) */
export function ChartCard({ title, desc, table, children, className, action }: {
  title: string; desc?: string; className?: string; action?: ReactNode;
  table?: { columns: string[]; rows: (string | number)[][] };
  children: ReactNode;
}) {
  const t = useT();
  const [asTable, setAsTable] = useState(false);
  return (
    <section className={cx('rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5', className)}>
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          {desc && <p className="mt-0.5 text-[13px] text-slate-500">{desc}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {table && (
            <button onClick={() => setAsTable((v) => !v)} aria-pressed={asTable} aria-label={asTable ? t('Show chart') : t('Show as table')} title={asTable ? t('Show chart') : t('Show as table')}
              className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
              {asTable ? <BarChart3 className="size-4" /> : <Table2 className="size-4" />}
            </button>
          )}
        </div>
      </div>
      <div className="px-3 pb-4 pt-2 sm:px-5">
        {asTable && table ? (
          <div className="max-h-72 overflow-auto rounded-xl ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-slate-50 text-xs text-slate-500"><tr>{table.columns.map((c, i) => <th key={i} className={cx('px-3 py-2 font-semibold', i > 0 && 'text-right')}>{c}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{table.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={cx('px-3 py-1.5 tabular', j > 0 && 'text-right')}>{v}</td>)}</tr>)}</tbody>
            </table>
          </div>
        ) : children}
      </div>
    </section>
  );
}

/** Tooltip shell used by all charts */
export function TipBox({ title, rows }: { title?: string; rows: { label: string; value: string; color?: string; dashed?: boolean }[] }) {
  return (
    <div className="min-w-40 rounded-xl bg-white px-3 py-2.5 text-xs shadow-xl ring-1 ring-slate-900/10">
      {title && <p className="mb-1.5 font-semibold text-ink">{title}</p>}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-600">
            {r.color && <span className="inline-block h-0 w-3 border-t-[3px]" style={{ borderColor: r.color, borderStyle: r.dashed ? 'dashed' : 'solid' }} />}
            {r.label}
          </span>
          <span className="font-semibold tabular text-ink">{r.value}</span>
        </div>
      ))}
    </div>
  );
}
