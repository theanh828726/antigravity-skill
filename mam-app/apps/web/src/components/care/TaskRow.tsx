import { useState, type ReactNode } from 'react';
import { Check, Undo2 } from 'lucide-react';
import { can, TASK_LOGS, type CareLog, type CareTask, type LogType } from '@mam/shared';
import { useFamily } from '../../lib/family';
import { hhmm } from '../../lib/format';
import { TypeIcon } from '../icons';
import { QuickLogSheet } from '../quicklog/QuickLogSheet';
import { Avatar, Button, cx, IconButton, useToast } from '../ui';

/** Đánh dấu "Đã làm": việc gắn với nhật ký thì mở bảng ghi, lưu xong liên kết log_id */
export function useTaskDone(): { start: (t: CareTask) => void; sheet: ReactNode } {
  const { store, userId } = useFamily();
  const toast = useToast();
  const [pending, setPending] = useState<{ task: CareTask; type: LogType } | null>(null);

  async function markDone(task: CareTask, log: CareLog | null) {
    const fresh = store.get('care_tasks', task.id) ?? task;
    await store.put('care_tasks', { ...fresh, done_at: new Date().toISOString(), done_by: userId, log_id: log?.id ?? null });
  }
  function start(task: CareTask) {
    const type = TASK_LOGS[task.type];
    if (type) return setPending({ task, type });
    void markDone(task, null).then(() =>
      toast(`Đã làm: ${task.title}`, 'success', { label: 'Hoàn tác', run: () => void store.put('care_tasks', { ...store.get('care_tasks', task.id)!, done_at: null, done_by: null, log_id: null }) }, 5000),
    );
  }
  const sheet = <QuickLogSheet type={pending?.type ?? null} onClose={() => setPending(null)} onSaved={(log) => pending && void markDone(pending.task, log)} />;
  return { start, sheet };
}

export function TaskRow({ task, onDone, onEdit, compact }: { task: CareTask; onDone: (t: CareTask) => void; onEdit?: (t: CareTask) => void; compact?: boolean }) {
  const { store, role, userId, memberOf } = useFamily();
  const assignee = memberOf(task.assignee_id);
  const doneBy = memberOf(task.done_by);
  const done = !!task.done_at;
  const canUndo = done && (task.done_by === userId || can(role, 'manageTasks'));
  const editable = !compact && !done && can(role, 'manageTasks') && onEdit;

  const main = (
    <>
      <span className={cx('tabular w-12 shrink-0 text-[15px] font-semibold', done && 'text-muted')}>{task.time}</span>
      <TypeIcon type={task.type} size={17} />
      <span className="min-w-0 flex-1">
        <span className={cx('line-clamp-2 block font-medium leading-snug', done && 'text-muted line-through decoration-1')}>{task.title}</span>
        <span className="flex items-center gap-1.5 text-sm text-muted">
          {done ? (
            <>
              <Check size={14} className="text-leaf" aria-hidden /> {doneBy ? doneBy.nickname || doneBy.name : 'Đã làm'} · {hhmm(task.done_at!)}
            </>
          ) : assignee ? (
            <>
              <Avatar name={assignee.nickname || assignee.name} color={assignee.color} size={16} /> {assignee.nickname || assignee.name}
            </>
          ) : (
            'Chưa giao'
          )}
        </span>
      </span>
    </>
  );

  return (
    <div className="flex min-h-16 items-center gap-2 px-2 py-1.5">
      {editable ? (
        <button className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-1 text-left hover:bg-leaf-soft/60" onClick={() => onEdit!(task)} aria-label={`Sửa việc ${task.title} lúc ${task.time}`}>
          {main}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 py-1">{main}</div>
      )}
      {!done && (
        <Button size="sm" variant="soft" onClick={() => onDone(task)} aria-label={`Đã làm: ${task.title} lúc ${task.time}`}>
          <Check size={16} aria-hidden /> Đã làm
        </Button>
      )}
      {canUndo && (
        <IconButton label={`Bỏ đánh dấu ${task.title}`} onClick={() => void store.put('care_tasks', { ...task, done_at: null, done_by: null, log_id: null })}>
          <Undo2 size={18} className="text-muted" />
        </IconButton>
      )}
    </div>
  );
}
