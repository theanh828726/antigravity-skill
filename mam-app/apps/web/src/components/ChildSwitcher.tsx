import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Plus } from 'lucide-react';
import { ageLabel, can } from '@mam/shared';
import { useFamily } from '../lib/family';
import { Avatar, cx } from './ui';

export function ChildSwitcher() {
  const { children, child, selectChild, today, role } = useFamily();
  const [open, setOpen] = useState(false);
  if (!child)
    return (
      <Link to="/gia-dinh" className="text-[15px] font-semibold text-leaf-deep">
        Thêm bé
      </Link>
    );
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="flex min-h-11 items-center gap-2 rounded-full border border-line bg-paper py-1 pl-1 pr-3"
      >
        <Avatar name={child.name} color={child.color} size={34} />
        <span className="text-[15px] font-semibold">{child.name}</span>
        <span className="text-[15px] text-muted">· {ageLabel(child.birth_date, today)}</span>
        {children.length > 1 && <ChevronDown size={18} aria-hidden />}
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          <ul role="listbox" aria-label="Chọn bé" className="anim-fade absolute left-0 top-full z-50 mt-2 w-64 rounded-2xl border border-line bg-paper p-1.5 shadow-lg">
            {children.map((c) => (
              <li key={c.id}>
                <button
                  role="option"
                  aria-selected={c.id === child.id}
                  onClick={() => {
                    selectChild(c.id);
                    setOpen(false);
                  }}
                  className={cx('flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left', c.id === child.id && 'bg-leaf-soft')}
                >
                  <Avatar name={c.name} color={c.color} size={30} />
                  <span className="flex-1">
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block text-sm text-muted">{ageLabel(c.birth_date, today)}</span>
                  </span>
                </button>
              </li>
            ))}
            {can(role, 'manageChildren') && (
              <li>
                <Link to="/gia-dinh?them-be=1" onClick={() => setOpen(false)} className="flex min-h-12 items-center gap-3 rounded-xl px-2 font-medium text-leaf-deep">
                  <Plus size={20} aria-hidden /> Thêm bé
                </Link>
              </li>
            )}
          </ul>
        </>
      )}
    </div>
  );
}
