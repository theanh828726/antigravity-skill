import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

const nf = new Intl.NumberFormat('vi-VN');
export const fmtMoney = (n: number | string | null | undefined) => `${nf.format(Number(n ?? 0))} ₫`;
export const fmtNum = (n: number | string | null | undefined) => nf.format(Number(n ?? 0));

export const fmtDate = (s?: string | null) => {
  if (!s) return '—';
  const d = new Date(s);
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
export const fmtDateTime = (s?: string | null) => {
  if (!s) return '—';
  const d = new Date(s);
  return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${fmtDate(s)}`;
};
export const toDateInput = (s?: string | null) => (s ? new Date(s).toISOString().slice(0, 10) : '');

export const fmtSize = (b: number) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export type Status = 'draft' | 'pending' | 'returned' | 'rejected' | 'approved' | 'paid' | 'cancelled';

export const STATUS: Record<Status, { label: string; cls: string; dot: string }> = {
  draft: { label: 'Nháp', cls: 'bg-slate-100 text-slate-700 ring-slate-200', dot: 'bg-slate-400' },
  pending: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-800 ring-amber-200', dot: 'bg-amber-500' },
  returned: { label: 'Trả lại', cls: 'bg-orange-50 text-orange-800 ring-orange-200', dot: 'bg-orange-500' },
  rejected: { label: 'Từ chối', cls: 'bg-red-50 text-red-700 ring-red-200', dot: 'bg-red-500' },
  approved: { label: 'Đã duyệt', cls: 'bg-brand-50 text-brand-700 ring-brand-200', dot: 'bg-brand-500' },
  paid: { label: 'Đã chi', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' },
  cancelled: { label: 'Đã huỷ', cls: 'bg-slate-100 text-slate-500 ring-slate-200', dot: 'bg-slate-300' },
};

export const EVENT_LABEL: Record<string, string> = {
  created: 'Tạo phiếu',
  updated: 'Chỉnh sửa phiếu',
  submitted: 'Gửi duyệt',
  resubmitted: 'Gửi lại sau chỉnh sửa',
  approved: 'Đã duyệt',
  returned: 'Trả lại để bổ sung',
  rejected: 'Từ chối',
  cancelled: 'Huỷ phiếu',
  assigned: 'Phân công kế toán',
  paid: 'Kế toán đã chi',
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
