import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { addDays, dayStart, LOG_LABEL, LOG_TYPES, localDate, type CareLog, type LogType } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { dayLabel } from '../lib/format';
import { LogRow } from '../components/quicklog/LogRow';
import { QuickLogSheet } from '../components/quicklog/QuickLogSheet';
import { Button, Card, Chip, EmptyState } from '../components/ui';

export function PageHeader({ title, back = '/' }: { title: string; back?: string }) {
  return (
    <div className="flex items-center gap-1 pt-2">
      <Link to={back} aria-label="Quay lại" className="grid h-11 w-11 place-items-center rounded-full hover:bg-leaf-soft">
        <ArrowLeft size={22} aria-hidden />
      </Link>
      <h1 className="text-[22px] font-bold tracking-tight">{title}</h1>
    </div>
  );
}

export function History() {
  useStoreVersion();
  const { store, child, today } = useFamily();
  const [filter, setFilter] = useState<LogType | 'all'>('all');
  const [days, setDays] = useState(7);
  const [editing, setEditing] = useState<CareLog | null>(null);
  const from = dayStart(addDays(today, -(days - 1))).toISOString();

  const all = child ? store.all('care_logs').filter((l) => l.child_id === child.id) : [];
  const groups = useMemo(() => {
    const list = all.filter((l) => l.started_at >= from && (filter === 'all' || l.type === filter)).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const map = new Map<string, CareLog[]>();
    for (const l of list) {
      const d = localDate(new Date(l.started_at));
      map.set(d, [...(map.get(d) ?? []), l]);
    }
    return [...map.entries()];
  }, [all, from, filter]);
  const older = all.some((l) => l.started_at < from);

  return (
    <div>
      <PageHeader title="Lịch sử" />
      <div className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Lọc theo loại">
        <Chip active={filter === 'all'} onClick={() => setFilter('all')} className="shrink-0">
          Tất cả
        </Chip>
        {LOG_TYPES.map((t) => (
          <Chip key={t} active={filter === t} onClick={() => setFilter(t)} className="shrink-0">
            {LOG_LABEL[t]}
          </Chip>
        ))}
      </div>
      {groups.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="Không có ghi chép">{filter === 'all' ? `Chưa có ghi chép nào trong ${days} ngày qua.` : `Chưa có ${LOG_LABEL[filter].toLowerCase()} trong ${days} ngày qua.`}</EmptyState>
        </div>
      ) : (
        groups.map(([d, list]) => (
          <section key={d} className="mt-5" aria-label={dayLabel(d, today)}>
            <h2 className="mb-2 px-1 text-[15px] font-semibold text-muted">
              {dayLabel(d, today)} · {list.length} ghi chép
            </h2>
            <Card className="divide-y divide-line p-1">
              {list.map((l) => (
                <LogRow key={l.id} log={l} onEdit={setEditing} />
              ))}
            </Card>
          </section>
        ))
      )}
      {older && (
        <Button variant="secondary" className="mt-5 w-full" onClick={() => setDays((d) => d + 7)}>
          Xem thêm 7 ngày trước
        </Button>
      )}
      <QuickLogSheet type={editing?.type ?? null} existing={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
