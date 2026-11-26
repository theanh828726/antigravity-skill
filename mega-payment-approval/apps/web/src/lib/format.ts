import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { getLang, localeOf } from './i18n';

const nf = () => new Intl.NumberFormat(getLang() === 'vi' ? 'vi-VN' : 'en-US');
export const fmtMoney = (n: number | string | null | undefined) => `${nf().format(Number(n ?? 0))} ₫`;
export const fmtNum = (n: number | string | null | undefined) => nf().format(Number(n ?? 0));

export const fmtDate = (s?: string | null) => {
  if (!s) return '—';
  return new Date(s).toLocaleDateString(localeOf(), { day: '2-digit', month: '2-digit', year: 'numeric' });
};
export const fmtDateTime = (s?: string | null) => {
  if (!s) return '—';
  const d = new Date(s);
  return `${d.toLocaleTimeString(localeOf(), { hour: '2-digit', minute: '2-digit' })} · ${fmtDate(s)}`;
};
export const toDateInput = (s?: string | null) => (s ? new Date(s).toISOString().slice(0, 10) : '');
/** YYYY-MM-DD in the browser's local calendar (not UTC) */
export const localIso = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const todayInput = () => localIso();

export const fmtSize = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** "3 h 20 m" style waiting time */
export function fmtAge(s?: string | null) {
  if (!s) return '—';
  const mins = Math.max(0, Math.round((Date.now() - new Date(s).getTime()) / 60000));
  if (mins < 60) return `${mins} m`;
  const h = Math.floor(mins / 60);
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} d`;
}

export type Status = 'draft' | 'pending' | 'returned' | 'rejected' | 'approved' | 'paid' | 'cancelled';

// Labels are English source strings; render with t().
export const STATUS: Record<Status, { label: string; cls: string; dot: string }> = {
  draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  pending: { label: 'Pending approval', cls: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  returned: { label: 'Returned', cls: 'bg-orange-50 text-orange-800 ring-orange-200', dot: 'bg-orange-500' },
  rejected: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  approved: { label: 'Approved', cls: 'bg-brand-50 text-brand-700 ring-brand-200', dot: 'bg-brand-500' },
  paid: { label: 'Paid', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  cancelled: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-500 ring-slate-200', dot: 'bg-slate-300' },
};

export const EVENT_LABEL: Record<string, string> = {
  created: 'Request created',
  updated: 'Request edited',
  submitted: 'Submitted for approval',
  resubmitted: 'Resubmitted after changes',
  approved: 'Approved',
  returned: 'Returned for changes',
  rejected: 'Rejected',
  cancelled: 'Request cancelled',
  assigned: 'Accountant assigned',
  paid: 'Payment completed',
};

export const APPROVER_LABEL: Record<string, string> = {
  dept_head: 'Department head',
  branch_director: 'Branch director',
  chief_accountant: 'Chief accountant',
  finance_director: 'Finance director',
  ceo: 'CEO',
};

export function useFetch<T>(url: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!url);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!url) return;
    let alive = true;
    setLoading(true);
    api
      .get<T>(url)
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, tick, ...deps]);

  return { data, error, loading, reload, setData };
}
