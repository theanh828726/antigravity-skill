import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Building2, ChevronDown, FilePlus2, FileText, KeyRound, LayoutDashboard, LogOut, Menu, Settings2, ShieldAlert, X } from 'lucide-react';
import { ROLE_LABEL, useAuth } from '../lib/auth';
import { cx } from './ui';

const nav: { to: string; label: string; icon: typeof FileText; end?: boolean }[] = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/requests', label: 'Phiếu của tôi', icon: FileText, end: true },
  { to: '/requests/new', label: 'Tạo đề nghị', icon: FilePlus2, end: true },
];

function Brand() {
  return (
    <div className="flex items-center gap-3 px-5 py-5">
      <img src="/mega-mark.png" alt="MEGA" className="h-9 w-auto" />
      <div className="leading-tight">
        <p className="text-[15px] font-bold tracking-tight text-navy-800">Payment</p>
        <p className="text-[11px] font-medium uppercase tracking-wider text-brand-600">Duyệt thanh toán</p>
      </div>
    </div>
  );
}

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { me } = useAuth();
  const items = [...nav];
  if (me?.isAdmin) items.push({ to: '/admin', label: 'Cấu hình', icon: Settings2, end: false });
  return (
    <nav className="flex-1 space-y-1 px-3" aria-label="Điều hướng chính">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
              isActive ? 'bg-mega text-white shadow-md' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700',
            )
          }
        >
          <Icon className="size-[18px]" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function Layout() {
  const { me, company, companyId, setCompanyId, logout, roles } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  const initials = (me?.fullName ?? '?')
    .replace(/\(.*\)/, '')
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <div className="flex min-h-full">
      {/* Sidebar desktop */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200/70 bg-white lg:flex">
        <Brand />
        <SideNav />
        <div className="m-3 rounded-xl bg-mega-soft p-3.5 text-xs text-slate-600">
          <p className="font-semibold text-navy-800">MEGA We care</p>
          <p className="mt-0.5">Mọi đề nghị thanh toán minh bạch, đúng quy trình.</p>
        </div>
      </aside>

      {/* Sidebar mobile */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-900/40" onClick={() => setOpen(false)} />
          <aside className="fade-up absolute inset-y-0 left-0 flex w-72 flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between pr-3">
              <Brand />
              <button onClick={() => setOpen(false)} aria-label="Đóng menu" className="grid size-9 place-items-center rounded-lg hover:bg-slate-100">
                <X className="size-5" />
              </button>
            </div>
            <SideNav onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200/70 bg-white/85 px-4 backdrop-blur lg:px-8">
          <button onClick={() => setOpen(true)} aria-label="Mở menu" className="grid size-10 place-items-center rounded-xl hover:bg-slate-100 lg:hidden">
            <Menu className="size-5" />
          </button>

          {/* Chọn công ty */}
          <div className="flex min-w-0 items-center gap-2 rounded-xl bg-brand-50 py-1.5 pl-3 pr-2 ring-1 ring-brand-100">
            <Building2 className="size-4 shrink-0 text-brand-600" />
            <label className="sr-only" htmlFor="company">Công ty</label>
            <select
              id="company"
              value={companyId ?? ''}
              onChange={(e) => setCompanyId(Number(e.target.value))}
              className="max-w-[48vw] truncate bg-transparent pr-1 text-sm font-semibold text-navy-800 focus:outline-none sm:max-w-sm"
            >
              {me?.companies.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="ml-auto" />
          <div className="relative">
            <button onClick={() => setMenu((v) => !v)} className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2.5 hover:bg-slate-100" aria-haspopup="menu" aria-expanded={menu}>
              <span className="grid size-9 place-items-center rounded-full bg-mega text-[13px] font-bold text-white">{initials}</span>
              <span className="hidden text-left leading-tight sm:block">
                <span className="block max-w-40 truncate text-sm font-semibold">{me?.fullName.replace(/\s*\(.*\)/, '')}</span>
                <span className="block max-w-40 truncate text-xs text-slate-500">
                  {me?.isAdmin ? 'Quản trị viên' : roles.map((r) => ROLE_LABEL[r]).join(' · ') || me?.position?.name}
                </span>
              </span>
              <ChevronDown className="size-4 text-slate-400" />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                <div role="menu" className="fade-up absolute right-0 z-20 mt-2 w-60 overflow-hidden rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-900/10">
                  <div className="border-b border-slate-100 px-4 py-2.5">
                    <p className="truncate text-sm font-semibold">{me?.fullName}</p>
                    <p className="truncate text-xs text-slate-500">{me?.email}</p>
                    <p className="mt-0.5 truncate text-xs text-brand-700">{company?.name}</p>
                  </div>
                  <button role="menuitem" onClick={() => { setMenu(false); nav('/profile'); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50">
                    <KeyRound className="size-4 text-slate-500" /> Mật khẩu & mã PIN
                  </button>
                  <button role="menuitem" onClick={() => logout()} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50">
                    <LogOut className="size-4" /> Đăng xuất
                  </button>
                </div>
              </>
            )}
          </div>
        </header>

        {me && !me.hasPin && (
          <button onClick={() => nav('/profile')} className="flex items-center justify-center gap-2 bg-amber-50 px-4 py-2 text-sm text-amber-900 hover:bg-amber-100">
            <ShieldAlert className="size-4" />
            Bạn chưa thiết lập mã PIN duyệt. <span className="font-semibold underline">Thiết lập ngay</span>
          </button>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
