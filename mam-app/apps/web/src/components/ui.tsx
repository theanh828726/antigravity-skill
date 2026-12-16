import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { createPortal } from 'react-dom';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-leaf text-white hover:brightness-95 night:text-[#1c1a17]',
  secondary: 'bg-paper text-ink border border-line hover:bg-leaf-soft',
  ghost: 'text-leaf-deep hover:bg-leaf-soft',
  danger: 'bg-danger text-white hover:brightness-95 night:text-[#1c1a17]',
  soft: 'bg-leaf-soft text-leaf-deep hover:brightness-95',
};

export function Button({ variant = 'primary', size = 'md', className, loading, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  return (
    <button
      {...p}
      disabled={p.disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition select-none disabled:opacity-50 disabled:pointer-events-none',
        size === 'sm' && 'min-h-9 px-3.5 text-[15px]',
        size === 'md' && 'min-h-11 px-5 text-[15px]',
        size === 'lg' && 'min-h-13 px-6 text-base w-full',
        VARIANT[variant],
        className,
      )}
    >
      {loading && <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button {...p} aria-label={label} title={label} className={cx('grid h-11 w-11 place-items-center rounded-full text-ink hover:bg-leaf-soft', className)}>
      {children}
    </button>
  );
}

export function Card({ className, children, as: As = 'section', ...p }: { className?: string; children: ReactNode; as?: any; [k: string]: any }) {
  return (
    <As {...p} className={cx('rounded-card border border-line bg-paper p-4', className)}>
      {children}
    </As>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('mb-2 mt-6 flex items-center justify-between gap-2 px-1', className)}>
      <h2 className="text-[17px] font-semibold">{children}</h2>
      {action}
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-medium">
        {label}
      </label>
      {children(id)}
      {hint && !error && <p className="text-sm text-muted">{hint}</p>}
      {error && (
        <p className="text-sm font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const inputCls = 'min-h-12 w-full rounded-xl border border-line bg-paper px-3.5 text-base outline-none focus:border-leaf focus:ring-2 focus:ring-leaf/30 placeholder:text-muted/70';
export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(inputCls, className)} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => (
  <div className="relative">
    <select {...p} className={cx(inputCls, 'appearance-none pr-10', className)} />
    <ChevronDown size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
  </div>
);
export const Textarea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(inputCls, 'min-h-20 py-3', className)} />;

/** Nhóm nút chọn một giá trị */
export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('flex gap-1 rounded-full bg-leaf-soft p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('min-h-10 flex-1 rounded-full px-3 text-[15px] font-medium transition', value === o.value ? 'bg-paper text-ink shadow-sm' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Nút bật/tắt dạng chip */
export function Chip({ active, onClick, children, className }: { active: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx('min-h-10 rounded-full border px-4 text-[15px] font-medium transition', active ? 'border-leaf bg-leaf text-white night:text-[#1c1a17]' : 'border-line bg-paper text-ink', className)}
    >
      {children}
    </button>
  );
}

export function Badge({ tone = 'muted', children, className }: { tone?: 'muted' | 'leaf' | 'amber' | 'danger' | 'clay'; children: ReactNode; className?: string }) {
  const t = {
    muted: 'bg-line/60 text-muted',
    leaf: 'bg-leaf-soft text-leaf-deep',
    amber: 'bg-amber-soft text-amber',
    danger: 'bg-danger-soft text-danger',
    clay: 'bg-clay-soft text-clay',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold', t, className)}>{children}</span>;
}

export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  const initials = name.trim().split(/\s+/).slice(-1)[0]?.[0]?.toUpperCase() ?? '?';
  return (
    <span aria-hidden className="inline-grid shrink-0 place-items-center rounded-full font-semibold text-white" style={{ background: color, width: size, height: size, fontSize: size * 0.42 }}>
      {initials}
    </span>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line px-6 py-8 text-center">
      {icon && <div className="text-leaf">{icon}</div>}
      <p className="font-semibold">{title}</p>
      {children && <p className="text-[15px] text-muted">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/** Bảng trượt từ dưới lên */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    // nội dung phía sau không bấm/đọc được khi bảng đang mở
    const root = document.getElementById('root');
    if (root) root.inert = true;
    setTimeout(() => ref.current?.querySelector<HTMLElement>('input,select,textarea,button:not([data-close])')?.focus(), 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      if (root) root.inert = false;
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="anim-fade absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />
      <div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="anim-sheet relative flex max-h-[92dvh] w-full max-w-[480px] flex-col rounded-t-[1.75rem] bg-cream">
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <IconButton label="Đóng" onClick={onClose} data-close>
            <X size={22} />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="safe-bottom border-t border-line px-5 pt-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Toast ---------- */
type Tone = 'info' | 'error' | 'success';
interface ToastItem {
  id: number;
  text: string;
  tone: Tone;
  action?: { label: string; run: () => void };
}
const ToastCtx = createContext<(text: string, tone?: Tone, action?: ToastItem['action'], ms?: number) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((text: string, tone: Tone = 'info', action?: ToastItem['action'], ms = 3500) => {
    const id = Date.now() + Math.random();
    // tối đa 2 thông báo cùng lúc để không che nội dung
    setItems((x) => [...x.filter((i) => i.text !== text), { id, text, tone, action }].slice(-2));
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), ms);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      {createPortal(
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4" aria-live="polite">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cx(
              'anim-fade pointer-events-auto flex w-full max-w-[440px] items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-medium shadow-lg',
              t.tone === 'error' ? 'bg-danger text-white night:text-[#1c1a17]' : 'bg-ink text-cream',
            )}
          >
            <span className="flex-1">{t.text}</span>
            {t.action && (
              <button
                className="rounded-full px-3 py-1 font-semibold underline-offset-2 hover:underline"
                onClick={() => {
                  t.action!.run();
                  setItems((x) => x.filter((i) => i.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>,
      document.body,
      )}
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function Spinner({ label = 'Đang tải' }: { label?: string }) {
  return <span role="status" aria-label={label} className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-leaf border-t-transparent" />;
}

/** Khối nội dung có tiêu đề */
export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <SectionTitle action={action}>{title}</SectionTitle>
      {children}
    </section>
  );
}
