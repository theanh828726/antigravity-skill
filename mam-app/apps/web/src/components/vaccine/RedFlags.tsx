import { AlertTriangle } from 'lucide-react';
import { RED_FLAGS, RED_FLAGS_NOTE, RED_FLAGS_SOURCES } from '@mam/shared';

/** Dấu hiệu cần đưa bé đi khám ngay sau tiêm */
export function RedFlags({ open = false }: { open?: boolean }) {
  return (
    <details className="group rounded-card border border-danger/25 bg-danger-soft/60 p-4" open={open}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-semibold text-danger">
        <AlertTriangle size={20} aria-hidden />
        <span className="flex-1">Dấu hiệu cần đưa bé đi khám ngay</span>
        <span className="text-sm font-medium group-open:hidden">Xem</span>
        <span className="hidden text-sm font-medium group-open:inline">Thu gọn</span>
      </summary>
      <p className="mt-2 text-[15px]">{RED_FLAGS_NOTE}</p>
      <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[15px]">
        {RED_FLAGS.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <p className="mt-3 text-[15px] font-semibold">Khi có một trong các dấu hiệu trên, đưa bé đến cơ sở y tế gần nhất hoặc gọi 115.</p>
      <p className="mt-2 text-xs text-muted">Nguồn: {RED_FLAGS_SOURCES.map((s) => s.split(':')[0]).join('; ')}</p>
    </details>
  );
}
