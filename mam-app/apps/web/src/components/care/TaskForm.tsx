import { useEffect, useState } from 'react';
import { localDate, shiftOf, TASK_LABEL, TASK_TYPES, taskIdFor, type CareTask, type TaskType } from '@mam/shared';
import { useFamily } from '../../lib/family';
import { uid } from '../../lib/format';
import { TypeIcon } from '../icons';
import { Button, Field, Input, Select, Sheet, cx, useToast } from '../ui';

/** Tạo / sửa việc chăm bé. Việc mới có thể lặp hằng ngày (tạo mẫu + việc của ngày đang xem). */
export function TaskForm({ open, date, task, onClose }: { open: boolean; date: string; task: CareTask | null; onClose: () => void }) {
  const { store, child, members, familyId } = useFamily();
  const toast = useToast();
  const template = task?.template_id ? store.get('task_templates', task.template_id) : undefined;
  const [type, setType] = useState<TaskType>('bottle');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('08:00');
  const [assignee, setAssignee] = useState<string>('');
  const [repeat, setRepeat] = useState(false);
  const [applyAll, setApplyAll] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setType(task?.type ?? 'bottle');
    setTitle(task?.title ?? TASK_LABEL.bottle);
    setTime(task?.time ?? nextHalfHour());
    setAssignee(task?.assignee_id ? String(task.assignee_id) : '');
    setRepeat(false);
    setApplyAll(true);
    setError(null);
  }, [open, task]);

  if (!open || !child) return null;

  function pickType(t: TaskType) {
    // đổi tiêu đề theo loại nếu người dùng chưa tự đặt
    if (!title.trim() || TASK_TYPES.some((x) => TASK_LABEL[x] === title)) setTitle(TASK_LABEL[t]);
    setType(t);
  }

  async function save() {
    if (!child) return;
    if (!title.trim()) return setError('Nhập tên việc');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return setError('Chọn giờ');
    const assignee_id = assignee ? Number(assignee) : null;
    const fields = { type, title: title.trim(), time, shift: shiftOf(time), assignee_id };
    if (task) {
      await store.put('care_tasks', { ...task, ...fields });
      if (template && applyAll) await store.put('task_templates', { ...template, type, title: fields.title, time_of_day: time, assignee_id });
      toast('Đã lưu việc', 'success');
    } else if (repeat) {
      const tpl = { id: uid(), family_id: familyId, child_id: child.id, type, title: fields.title, time_of_day: time, assignee_id, repeat: 'daily' as const, active: true, start_date: date, deleted_at: null };
      await store.put('task_templates', tpl);
      await store.put('care_tasks', { id: taskIdFor(tpl.id, date), family_id: familyId, child_id: child.id, date, ...fields, template_id: tpl.id, done_at: null, done_by: null, log_id: null, note: null, deleted_at: null });
      toast(`Đã tạo việc lặp lại hằng ngày lúc ${time}`, 'success');
    } else {
      await store.put('care_tasks', { id: uid(), family_id: familyId, child_id: child.id, date, ...fields, template_id: null, done_at: null, done_by: null, log_id: null, note: null, deleted_at: null });
      toast('Đã thêm việc', 'success');
    }
    onClose();
  }

  async function remove(stopRepeat: boolean) {
    if (!task) return;
    const snapshot = task;
    await store.remove('care_tasks', task.id);
    if (stopRepeat && template) await store.put('task_templates', { ...template, active: false });
    onClose();
    toast(stopRepeat ? 'Đã xoá và dừng lặp lại' : 'Đã xoá việc', 'info', stopRepeat ? undefined : { label: 'Hoàn tác', run: () => void store.put('care_tasks', { ...snapshot, deleted_at: null }) }, 5000);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={task ? 'Sửa việc' : 'Thêm việc'}
      footer={
        <Button size="lg" onClick={() => void save()}>
          Lưu
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <p className="mb-1.5 text-[15px] font-medium" id="task-type">
            Loại việc
          </p>
          <div role="radiogroup" aria-labelledby="task-type" className="grid grid-cols-3 gap-2">
            {TASK_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={type === t}
                onClick={() => pickType(t)}
                className={cx('flex min-h-12 items-center gap-2 rounded-xl border px-2 text-left text-sm font-medium', type === t ? 'border-leaf bg-leaf-soft' : 'border-line bg-paper')}
              >
                <TypeIcon type={t} size={15} boxed={false} />
                {TASK_LABEL[t]}
              </button>
            ))}
          </div>
        </div>
        <Field label="Tên việc">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Giờ">{(id) => <Input id={id} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}</Field>
          <Field label="Giao cho">
            {(id) => (
              <Select id={id} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
                <option value="">Chưa giao</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.nickname || m.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {!task && (
          <label className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-paper px-3">
            <input type="checkbox" className="h-5 w-5 accent-[var(--leaf)]" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
            <span>
              <span className="block font-medium">Lặp lại hằng ngày</span>
              <span className="block text-sm text-muted">Mầm tự tạo việc này mỗi ngày từ {date === localDate() ? 'hôm nay' : 'ngày đang xem'}.</span>
            </span>
          </label>
        )}
        {task && template && (
          <label className="flex min-h-12 items-center gap-3 rounded-xl border border-line bg-paper px-3">
            <input type="checkbox" className="h-5 w-5 accent-[var(--leaf)]" checked={applyAll} onChange={(e) => setApplyAll(e.target.checked)} />
            <span>
              <span className="block font-medium">Áp dụng cho các ngày sau</span>
              <span className="block text-sm text-muted">Việc này lặp lại hằng ngày.</span>
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[15px] font-medium text-danger">
            {error}
          </p>
        )}
        {task && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <Button variant="secondary" className="text-danger" onClick={() => void remove(false)}>
              Xoá việc {template ? 'của ngày này' : 'này'}
            </Button>
            {template && (
              <Button variant="ghost" className="text-danger" onClick={() => void remove(true)}>
                Xoá và dừng lặp lại
              </Button>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

function nextHalfHour() {
  const d = new Date(Date.now() + 30 * 60_000);
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', hour12: false }).format(d).split(':').map(Number);
  return `${String(h % 24).padStart(2, '0')}:${m < 30 ? '00' : '30'}`;
}
