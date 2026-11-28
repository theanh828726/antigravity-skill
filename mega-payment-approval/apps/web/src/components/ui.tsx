import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Loader2, X } from 'lucide-react';
import { STATUS, fmtNum, type Status } from '../lib/format';
import { useLang, useT } from '../lib/i18n';
import { api } from '../lib/api';

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

/* ---------- Button ---------- */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export function Button({
  variant = 'primary', loading, icon, className, children, disabled, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean; icon?: ReactNode }) {
  const styles: Record<BtnVariant, string> = {
    primary: 'bg-mega text-white shadow-sm hover:brightness-110 active:brightness-95',
    secondary: 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50',
    ghost: 'text-slate-600 hover:bg-slate-100',
    danger: 'bg-white text-red-600 ring-1 ring-red-200 hover:bg-red-50',
  };
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500',
        'disabled:cursor-not-allowed disabled:opacity-50',
        styles[variant], className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/* ---------- Form controls ---------- */
const control =
  'w-full rounded-xl border-0 bg-white px-3.5 text-sm text-ink ring-1 ring-slate-200 placeholder:text-slate-400 ' +
  'transition focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-50 disabled:text-slate-500';

export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(control, 'h-10', className)} />;
}
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cx(control, 'min-h-20 py-2.5', className)} />;
}
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...p} className={cx(control, 'h-10 pr-8', className)}>
      {children}
    </select>
  );
}

export function Field({ label, required, hint, error, children, className }: {
  label: string; required?: boolean; hint?: string; error?: string; children: ReactNode; className?: string;
}) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
    </label>
  );
}

/** Ô nhập tiền VND, tự chèn dấu chấm phân cách hàng nghìn */
export function MoneyInput({ value, onChange, className, ...p }: {
  value: number; onChange: (n: number) => void; className?: string; placeholder?: string; disabled?: boolean; 'aria-label'?: string;
}) {
  return (
    <input
      {...p}
      inputMode="numeric"
      value={value ? fmtNum(value) : ''}
      onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)}
      className={cx(control, 'h-10 text-right tabular', className)}
    />
  );
}

/* ---------- Surfaces ---------- */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx('rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5', className)}>{children}</div>;
}
export function CardHeader({ title, desc, action }: { title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {desc && <p className="mt-0.5 text-[13px] text-slate-500">{desc}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatusBadge({ status, round }: { status: Status; round?: number }) {
  const t = useT();
  const s = STATUS[status] ?? STATUS.draft;
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset', s.cls)}>
      <span className={cx('size-1.5 rounded-full', s.dot)} />
      {t(s.label)}
      {round && round > 1 ? <span className="opacity-70">{t('· attempt {n}', { n: round })}</span> : null}
    </span>
  );
}

export function Spinner({ label }: { label?: string }) {
  const t = useT();
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500" role="status">
      <Loader2 className="size-4 animate-spin" /> {label ?? t('Loading…')}
    </div>
  );
}

export function Empty({ icon, title, desc, action }: { icon: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600">{icon}</div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {desc && <p className="mt-1 max-w-sm text-[13px] text-slate-500">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700 ring-1 ring-red-200">
      <AlertCircle className="mt-0.5 size-4 shrink-0" /> <span>{message}</span>
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  const t = useT();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // lock background scroll while the dialog is open
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  // Rendered in <body> so "fixed" is relative to the viewport, never to an animated page container
  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-900/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cx('fade-up relative flex max-h-[90vh] w-full flex-col rounded-2xl bg-white shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 className="text-base font-semibold">{title}</h3>
          <button onClick={onClose} aria-label={t('Close')} className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100">
            <X className="size-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Toast ---------- */
type Toast = { id: number; kind: 'ok' | 'err'; text: string };
const ToastCtx = createContext<(kind: Toast['kind'], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const push = useCallback((kind: Toast['kind'], text: string) => {
    const id = ++idRef.current;
    setItems((l) => [...l, { id, kind, text }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="fade-up pointer-events-auto flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm text-white shadow-xl">
            {t.kind === 'ok' ? <CheckCircle2 className="size-4 text-emerald-400" /> : <AlertCircle className="size-4 text-red-400" />}
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function PageHeader({ title, desc, actions }: { title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{title}</h1>
        {desc && <p className="mt-1 text-sm text-slate-500">{desc}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}

/** EN | VI toggle. Persists locally and, when signed in, on the user profile. */
export function LangSwitch({ className, tone = 'light' }: { className?: string; tone?: 'light' | 'dark' }) {
  const { lang, setLang } = useLang();
  const pick = (l: 'en' | 'vi') => {
    if (l === lang) return;
    setLang(l);
    try { sessionStorage.setItem('mega.lang.explicit', '1'); } catch { /* ignore */ }
    api.put('/api/me/lang', { lang: l }).catch(() => {}); // fails silently when not signed in
  };
  return (
    <div role="group" aria-label="Language" className={cx('inline-flex rounded-lg p-0.5 text-xs font-bold ring-1', tone === 'dark' ? 'bg-white/10 ring-white/25' : 'bg-white ring-slate-200', className)}>
      {(['en', 'vi'] as const).map((l) => (
        <button key={l} type="button" onClick={() => pick(l)} aria-pressed={lang === l}
          className={cx('rounded-md px-2.5 py-1 uppercase transition',
            lang === l ? (tone === 'dark' ? 'bg-white text-navy-800' : 'bg-mega text-white') : (tone === 'dark' ? 'text-white/80 hover:text-white' : 'text-slate-500 hover:text-slate-800'))}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** 6-digit PIN boxes with auto-advance and paste support */
export function PinInput({ value, onChange, autoFocus, disabled }: { value: string; onChange: (v: string) => void; autoFocus?: boolean; disabled?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const t = useT();
  const set = (i: number, d: string) => {
    const arr = value.padEnd(6, ' ').split('');
    arr[i] = d || ' ';
    onChange(arr.join('').replace(/\s+$/, '').replace(/ /g, ''));
  };
  return (
    <div className="flex justify-center gap-1.5 sm:gap-2" role="group" aria-label={t('PIN')}>
      {Array.from({ length: 6 }, (_, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} type="password" inputMode="numeric" autoComplete="off" maxLength={1}
          disabled={disabled} autoFocus={autoFocus && i === 0} value={value[i] ?? ''} aria-label={`${t('PIN')} ${i + 1}`}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '').slice(-1);
            if (!d) return set(i, '');
            set(i, d);
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !value[i]) refs.current[i - 1]?.focus(); }}
          onPaste={(e) => { const p = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6); if (p) { e.preventDefault(); onChange(p); refs.current[Math.min(p.length, 5)]?.focus(); } }}
          className="size-11 rounded-xl bg-white text-center text-lg font-bold sm:size-12 text-ink ring-1 ring-slate-300 transition focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:bg-slate-50" />
      ))}
    </div>
  );
}

export { cx };
