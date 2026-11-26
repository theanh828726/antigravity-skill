import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Banknote, BarChart3, Building2, ChevronDown, ClipboardCheck, FilePlus2, FileSpreadsheet, Wallet, FileText, KeyRound, LayoutDashboard, LogOut, Menu, Settings2, ShieldAlert, X,
} from 'lucide-react';
import { api } from '../lib/api';
import { ROLE_LABEL, useAuth } from '../lib/auth';
import { useLoc, useT } from '../lib/i18n';
import { LangSwitch, cx } from './ui';

function Brand() {
  const t = useT();
  return (
    <div className="flex items-center gap-3 px-5 py-5">
      <img src="/mega-mark.png" alt="MEGA" className="h-9 w-auto" />
      <div className="leading-tight">
        <p className="text-[15px] font-bold tracking-tight text-navy-800">Payment</p>
        <p className="text-[11px] font-medium uppercase tracking-wider text-brand-600">{t('Payment approval')}</p>
      </div>
    </div>
  );
}

function usePendingCount() {
  const { companyId } = useAuth();
  const loc = useLocation();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!companyId) return;
    let alive = true;
    const load = () => api.get<{ count: number }>(`/api/approvals/count?companyId=${companyId}`).then((r) => alive && setN(r.count)).catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, [companyId, loc.pathname]);
  return n;
}

function SideNav({ onNavigate }: { onNavigate?: () => void }) {
  const { me, isAccounting, isViewer, roles } = useAuth();
  const t = useT();
  const pending = usePendingCount();
  const canApprove = !!me && (me.isAdmin || roles.some((r) => ['approver', 'branch_director', 'chief_accountant', 'finance_director', 'ceo'].includes(r)) || pending > 0);

  const canReport = !!me && (me.isAdmin || me.companies.some((c) => c.roles.some((r) => ['ceo', 'finance_director', 'branch_director'].includes(r))));
  const items: { to: string; label: string; icon: typeof FileText; end?: boolean; badge?: number }[] = [
    { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  ];
  if (canReport) items.push({ to: '/dashboard', label: 'Dashboard', icon: BarChart3 });
  if (canApprove) items.push({ to: '/approvals', label: 'Approvals', icon: ClipboardCheck, badge: pending });
  items.push({ to: '/requests', label: 'My requests', icon: FileText, end: true }, { to: '/requests/new', label: 'New request', icon: FilePlus2, end: true });
  if (isAccounting) items.push({ to: '/accounting', label: 'Accounting', icon: Banknote });
  if (isViewer) items.push({ to: '/budgets', label: 'Budgets', icon: Wallet });
  if (canReport) items.push({ to: '/reports', label: 'Reports', icon: FileSpreadsheet });
  if (me?.isAdmin) items.push({ to: '/admin', label: 'Settings', icon: Settings2 });

  return (
    <nav className="flex-1 space-y-1 px-3" aria-label={t('Main navigation')}>
      {items.map(({ to, label, icon: Icon, end, badge }) => (
        <NavLink key={to} to={to} end={end} onClick={onNavigate}
          className={({ isActive }) => cx('group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition',
            isActive ? 'bg-mega text-white shadow-md' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700')}>
          <Icon className="size-[18px]" />
          <span className="flex-1">{t(label)}</span>
          {!!badge && <span className="grid min-w-5 place-items-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">{badge}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

export default function Layout() {
  const { me, company, companyId, setCompanyId, logout, roles } = useAuth();
  const t = useT();
  const loc = useLoc();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  const initials = (me?.fullName ?? '?').replace(/\(.*\)/, '').trim().split(/\s+/).slice(-2).map((w) => w[0]).join('').toUpperCase();
  const cleanName = me?.fullName.replace(/\s*\(.*\)/, '');

  return (
    <div className="flex min-h-full">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200/70 bg-white lg:flex">
        <Brand />
        <SideNav />
        <div className="m-3 rounded-xl bg-mega-soft p-3.5 text-xs text-slate-600">
          <p className="font-semibold text-navy-800">MEGA We care</p>
          <p className="mt-0.5">{t('Every payment request, transparent and on process.')}</p>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-900/40" onClick={() => setOpen(false)} />
          <aside className="fade-up absolute inset-y-0 left-0 flex w-72 flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between pr-3">
              <Brand />
              <button onClick={() => setOpen(false)} aria-label={t('Close menu')} className="grid size-9 place-items-center rounded-lg hover:bg-slate-100"><X className="size-5" /></button>
            </div>
            <SideNav onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2.5 border-b border-slate-200/70 bg-white/85 px-3 backdrop-blur sm:gap-3 lg:px-8">
          <button onClick={() => setOpen(true)} aria-label={t('Open menu')} className="grid size-10 place-items-center rounded-xl hover:bg-slate-100 lg:hidden"><Menu className="size-5" /></button>

          <div className="flex min-w-0 items-center gap-2 rounded-xl bg-brand-50 py-1.5 pl-3 pr-2 ring-1 ring-brand-100">
            <Building2 className="size-4 shrink-0 text-brand-600" />
            <label className="sr-only" htmlFor="company">{t('Company')}</label>
            <select id="company" value={companyId ?? ''} onChange={(e) => setCompanyId(Number(e.target.value))}
              className="max-w-[34vw] truncate bg-transparent pr-1 text-sm font-semibold text-navy-800 focus:outline-none sm:max-w-sm">
              {me?.companies.map((c) => <option key={c.id} value={c.id}>{loc(c)}</option>)}
            </select>
          </div>

          <div className="ml-auto flex items-center gap-2">
            <LangSwitch />
            <div className="relative">
              <button onClick={() => setMenu((v) => !v)} className="flex items-center gap-2.5 rounded-xl py-1.5 pl-1.5 pr-2 hover:bg-slate-100" aria-haspopup="menu" aria-expanded={menu}>
                <span className="grid size-9 place-items-center rounded-full bg-mega text-[13px] font-bold text-white">{initials}</span>
                <span className="hidden text-left leading-tight md:block">
                  <span className="block max-w-40 truncate text-sm font-semibold">{cleanName}</span>
                  <span className="block max-w-40 truncate text-xs text-slate-500">
                    {me?.isAdmin ? t('Administrator') : roles.map((r) => t(ROLE_LABEL[r])).join(' · ') || (me?.position ? loc(me.position) : '')}
                  </span>
                </span>
                <ChevronDown className="size-4 text-slate-400" />
              </button>
              {menu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                  <div role="menu" className="fade-up absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl bg-white py-1 shadow-xl ring-1 ring-slate-900/10">
                    <div className="border-b border-slate-100 px-4 py-2.5">
                      <p className="truncate text-sm font-semibold">{me?.fullName}</p>
                      <p className="truncate text-xs text-slate-500">{me?.email}</p>
                      <p className="mt-0.5 truncate text-xs text-brand-700">{company ? loc(company) : ''}</p>
                    </div>
                    <button role="menuitem" onClick={() => { setMenu(false); nav('/profile'); }} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-slate-50">
                      <KeyRound className="size-4 text-slate-500" /> {t('Account, PIN & delegation')}
                    </button>
                    <button role="menuitem" onClick={() => logout()} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50">
                      <LogOut className="size-4" /> {t('Sign out')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {me?.mustChangePw && (
          <button onClick={() => nav('/profile')} className="flex items-center justify-center gap-2 bg-red-50 px-4 py-2 text-sm text-red-900 hover:bg-red-100">
            <ShieldAlert className="size-4" />
            {t('Please change your temporary password.')} <span className="font-semibold underline">{t('Change now')}</span>
          </button>
        )}
        {me && !me.hasPin && (
          <button onClick={() => nav('/profile')} className="flex items-center justify-center gap-2 bg-amber-50 px-4 py-2 text-sm text-amber-900 hover:bg-amber-100">
            <ShieldAlert className="size-4" />
            {t('You have not set up an approval PIN.')} <span className="font-semibold underline">{t('Set up now')}</span>
          </button>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8 lg:py-8"><Outlet /></main>
      </div>
    </div>
  );
}
