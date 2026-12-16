import type { ReactNode } from 'react';

/** Khung chung cho màn đăng nhập / đăng ký / lời mời / bắt đầu */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="safe-top mx-auto flex min-h-dvh max-w-[440px] flex-col px-5 pb-10">
      <div className="flex items-center gap-2.5 pt-8">
        <img src="/favicon.svg" alt="" className="h-10 w-10" />
        <span className="text-xl font-bold tracking-tight text-leaf-deep">Mầm</span>
      </div>
      <h1 className="mt-10 text-[28px] font-bold leading-tight tracking-tight">{title}</h1>
      {subtitle && <p className="mt-2 text-[17px] text-muted">{subtitle}</p>}
      <div className="mt-8">{children}</div>
      {footer && <div className="mt-8 text-center text-[15px] text-muted">{footer}</div>}
    </div>
  );
}

export function FormError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2.5 text-[15px] font-medium text-danger">
      {error}
    </p>
  );
}
