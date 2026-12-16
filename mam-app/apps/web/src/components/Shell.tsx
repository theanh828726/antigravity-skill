import { NavLink, Outlet } from 'react-router-dom';
import { CloudOff, House, RefreshCw, Syringe, Users, ListChecks } from 'lucide-react';
import { ChildSwitcher } from './ChildSwitcher';
import { TimerBanner } from './TimerBanner';
import { useSyncStatus } from '../lib/family';
import { cx } from './ui';

const NAV = [
  { to: '/', label: 'Hôm nay', icon: House, end: true },
  { to: '/cung-cham', label: 'Cùng chăm', icon: ListChecks },
  { to: '/tiem-chung', label: 'Tiêm chủng', icon: Syringe },
  { to: '/gia-dinh', label: 'Gia đình', icon: Users },
];

export function SyncBadge() {
  const s = useSyncStatus();
  if (!s.online)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-3 py-1.5 text-[13px] font-semibold text-amber" role="status">
        <CloudOff size={15} aria-hidden /> Offline{s.pending ? ` · Chưa đồng bộ (${s.pending})` : ''}
      </span>
    );
  if (s.pending)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-3 py-1.5 text-[13px] font-semibold text-amber" role="status">
        <RefreshCw size={15} className={cx(s.syncing && 'animate-spin')} aria-hidden /> Chưa đồng bộ ({s.pending})
      </span>
    );
  return null;
}

export function Shell() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <header className="safe-top sticky top-0 z-30 flex items-center justify-between gap-2 bg-cream/95 px-4 pb-2 backdrop-blur">
        <ChildSwitcher />
        <SyncBadge />
      </header>
      <TimerBanner />
      <main className="flex-1 px-4 pb-28">
        <Outlet />
      </main>
      <nav aria-label="Điều hướng chính" className="safe-bottom fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[480px] border-t border-line bg-paper/95 px-2 pt-1.5 backdrop-blur">
        <ul className="grid grid-cols-4">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <li key={to}>
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) => cx('flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[13px] font-medium', isActive ? 'text-leaf-deep' : 'text-muted')}
              >
                {({ isActive }) => (
                  <>
                    <span className={cx('grid h-8 w-14 place-items-center rounded-full transition', isActive && 'bg-leaf-soft')}>
                      <Icon size={21} strokeWidth={isActive ? 2.4 : 2} aria-hidden />
                    </span>
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
