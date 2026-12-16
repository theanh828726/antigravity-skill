import { useMemo, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { addDays, can, SHIFT_HOURS, SHIFT_LABEL, SHIFT_ORDER, type CareTask, type Shift } from '@mam/shared';
import { useFamily, useStoreVersion } from '../lib/family';
import { dayLabel, ddmm, weekday } from '../lib/format';
import { TaskForm } from '../components/care/TaskForm';
import { TaskRow, useTaskDone } from '../components/care/TaskRow';
import { Avatar, Button, Card, cx, EmptyState, Sheet, useToast } from '../components/ui';

/** Sắp việc trong ca: ca đêm 22h→06h nên giờ sau nửa đêm xếp sau */
const order = (t: CareTask) => (t.shift === 'night' && t.time < '06:00' ? '1' : '0') + t.time;

export function CareTogether() {
  useStoreVersion();
  const { store, child, today, role, members } = useFamily();
  const toast = useToast();
  const [date, setDate] = useState(today);
  const [form, setForm] = useState<{ task: CareTask | null } | null>(null);
  const [assignShift, setAssignShift] = useState<Shift | null>(null);
  const done = useTaskDone();
  const manage = can(role, 'manageTasks');
  const days = useMemo(() => Array.from({ length: 9 }, (_, i) => addDays(today, i - 2)), [today]);

  if (!child) return <EmptyState title="Chưa có bé nào">Thêm bé trong mục Gia đình để bắt đầu chia việc.</EmptyState>;

  const tasks = store
    .all('care_tasks')
    .filter((t) => t.child_id === child.id && t.date === date)
    .sort((a, b) => order(a).localeCompare(order(b)));
  const doneCount = tasks.filter((t) => t.done_at).length;

  async function assignAll(shift: Shift, userId: number) {
    const list = tasks.filter((t) => t.shift === shift && !t.done_at);
    for (const t of list) await store.put('care_tasks', { ...t, assignee_id: userId });
    const m = members.find((x) => x.user_id === userId);
    toast(`Đã giao ${list.length} việc ca ${SHIFT_LABEL[shift].toLowerCase()} cho ${m?.nickname || m?.name}`, 'success');
    setAssignShift(null);
  }

  return (
    <div className="pt-2">
      <div className="flex items-center justify-between gap-2 px-1 pt-2">
        <h1 className="text-[22px] font-bold tracking-tight">Cùng chăm</h1>
        {manage && (
          <Button size="sm" onClick={() => setForm({ task: null })}>
            <Plus size={18} aria-hidden /> Thêm việc
          </Button>
        )}
      </div>

      <div className="-mx-4 mt-3 flex snap-x gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Chọn ngày">
        {days.map((d) => (
          <button
            key={d}
            role="tab"
            aria-selected={d === date}
            onClick={() => setDate(d)}
            className={cx('flex min-h-16 w-14 shrink-0 snap-start flex-col items-center justify-center rounded-2xl border text-sm', d === date ? 'border-leaf bg-leaf text-white night:text-[#1c1a17]' : 'border-line bg-paper')}
          >
            <span className={cx('text-[13px]', d === date ? 'opacity-90' : 'text-muted')}>{d === today ? 'Nay' : weekday(d)}</span>
            <span className="tabular text-[17px] font-semibold">{d.slice(8, 10)}</span>
          </button>
        ))}
      </div>

      <Card className="mt-4">
        <div className="flex items-baseline justify-between">
          <p className="font-semibold">{dayLabel(date, today)}</p>
          <p className="tabular text-sm text-muted">
            {doneCount}/{tasks.length} việc đã xong
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full rounded-full bg-leaf transition-all" style={{ width: tasks.length ? `${(doneCount / tasks.length) * 100}%` : 0 }} />
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2" aria-label="Việc theo người">
          {members.map((m) => {
            const mine = tasks.filter((t) => t.assignee_id === m.user_id);
            return (
              <li key={m.user_id} className="flex items-center gap-1.5 text-sm">
                <Avatar name={m.nickname || m.name} color={m.color} size={22} />
                <span className="font-medium">{m.nickname || m.name}</span>
                <span className="tabular text-muted">
                  {mine.filter((t) => t.done_at).length}/{mine.length}
                </span>
              </li>
            );
          })}
          {tasks.some((t) => t.assignee_id == null) && (
            <li className="text-sm text-muted">Chưa giao: {tasks.filter((t) => t.assignee_id == null).length}</li>
          )}
        </ul>
      </Card>

      {tasks.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Users size={32} aria-hidden />}
            title={`Chưa có việc nào ${dayLabel(date, today).toLowerCase()}`}
            action={manage ? <Button onClick={() => setForm({ task: null })}>Thêm việc đầu tiên</Button> : undefined}
          >
            {manage ? 'Tạo các việc như cho bú, tắm, uống thuốc và giao cho từng người. Việc lặp lại hằng ngày sẽ tự xuất hiện.' : 'Bố/Mẹ sẽ giao việc cho bạn ở đây.'}
          </EmptyState>
        </div>
      ) : (
        SHIFT_ORDER.map((s) => {
          const list = tasks.filter((t) => t.shift === s);
          if (!list.length) return null;
          const open = list.filter((t) => !t.done_at).length;
          return (
            <section key={s} className="mt-5" aria-labelledby={`shift-${s}`}>
              <div className="mb-2 flex items-center justify-between px-1">
                <h2 id={`shift-${s}`} className="text-[17px] font-semibold">
                  Ca {SHIFT_LABEL[s].toLowerCase()} <span className="text-sm font-normal text-muted">· {SHIFT_HOURS[s]} · {list.length} việc</span>
                </h2>
                {manage && open > 0 && (
                  <Button size="sm" variant="ghost" onClick={() => setAssignShift(s)}>
                    Giao cả ca
                  </Button>
                )}
              </div>
              <Card className="divide-y divide-line p-1">
                {list.map((t) => (
                  <TaskRow key={t.id} task={t} onDone={done.start} onEdit={(task) => setForm({ task })} />
                ))}
              </Card>
            </section>
          );
        })
      )}

      <TaskForm open={!!form} date={date} task={form?.task ?? null} onClose={() => setForm(null)} />
      <Sheet open={!!assignShift} onClose={() => setAssignShift(null)} title={assignShift ? `Giao cả ca ${SHIFT_LABEL[assignShift].toLowerCase()} (${ddmm(date)})` : ''}>
        <p className="mb-3 text-[15px] text-muted">Các việc chưa làm trong ca sẽ được giao cho:</p>
        <ul className="flex flex-col gap-2">
          {members.map((m) => (
            <li key={m.user_id}>
              <button onClick={() => void assignAll(assignShift!, m.user_id)} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line bg-paper px-3 text-left font-medium hover:bg-leaf-soft">
                <Avatar name={m.nickname || m.name} color={m.color} size={32} />
                {m.nickname || m.name}
                <span className="ml-auto text-sm text-muted">{m.role === 'parent' ? 'Bố/Mẹ' : 'Người chăm'}</span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
      {done.sheet}
    </div>
  );
}
