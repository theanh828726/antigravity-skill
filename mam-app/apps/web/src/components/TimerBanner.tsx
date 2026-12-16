import { useEffect, useState } from 'react';
import type { CareLog } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { clock } from '../lib/format';
import { breastSeconds, getRunning, setRunning, stopBreast, switchSide } from '../lib/timers';
import { TypeIcon } from './icons';
import { Button, useToast } from './ui';

/** Banner nổi khi đang bấm giờ bú mẹ / giấc ngủ */
export function TimerBanner() {
  useStoreVersion();
  const { store, child } = useFamily();
  const toast = useToast();
  const [now, setNow] = useState(Date.now());
  const open = child ? store.all('care_logs').filter((l) => l.child_id === child.id && !l.ended_at && (l.type === 'sleep' || l.type === 'breast')) : [];
  useEffect(() => {
    if (!open.length) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open.length]);
  if (!open.length) return null;

  return (
    <div className="sticky top-[60px] z-20 mx-4 mb-2 flex flex-col gap-2">
      {open.map((l: CareLog) => {
        const running = getRunning(l.id);
        const elapsed = now - new Date(l.started_at).getTime();
        return (
          <div key={l.id} className="flex items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-2.5 shadow-sm" role="timer" aria-live="off">
            <TypeIcon type={l.type} size={18} />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold">{l.type === 'sleep' ? `${child!.name} đang ngủ` : `Đang bú mẹ${running ? ` · bên ${running.side === 'left' ? 'trái' : 'phải'}` : ''}`}</p>
              <p className="tabular text-sm text-muted">{l.type === 'breast' ? clock(breastSeconds(l, now) * 1000) : clock(elapsed)}</p>
            </div>
            {l.type === 'breast' && (
              <Button size="sm" variant="secondary" onClick={() => void switchSide(store, l)}>
                Đổi bên
              </Button>
            )}
            <Button
              size="sm"
              onClick={async () => {
                if (l.type === 'breast') await stopBreast(store, l);
                else {
                  await store.put('care_logs', { ...l, ended_at: new Date().toISOString() });
                  setRunning(l.id, null);
                }
                toast(l.type === 'sleep' ? 'Đã lưu giấc ngủ' : 'Đã lưu cữ bú mẹ', 'success');
              }}
            >
              {l.type === 'sleep' ? 'Bé dậy' : 'Dừng'}
            </Button>
          </div>
        );
      })}
    </div>
  );
}
