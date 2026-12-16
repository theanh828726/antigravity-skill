import { useEffect, useMemo, useState } from 'react';
import { CareLogSchema, LOG_LABEL, type CareLog, type LogType } from '@mam/shared';
import { useFamily } from '../../lib/family';
import { cm, fromLocalInput, kg, toLocalInput, uid } from '../../lib/format';
import { setRunning, startBreast } from '../../lib/timers';
import { Trash2 } from 'lucide-react';
import { Button, Chip, Field, Input, Segmented, Sheet, Textarea, useToast } from '../ui';

export interface QuickLogProps {
  type: LogType | null;
  onClose: () => void;
  /** Sửa bản ghi có sẵn */
  existing?: CareLog | null;
  /** Thời điểm điền sẵn (ví dụ giờ của việc trong Cùng chăm) */
  startedAt?: string;
  onSaved?: (log: CareLog) => void;
}

const BOTTLE_CHIPS = [60, 90, 120, 150, 180];

/** Tóm tắt một bản ghi, dùng cho thông báo và danh sách */
export function logSummary(l: CareLog) {
  switch (l.type) {
    case 'bottle':
      return `${l.data.ml} ml ${l.data.milk === 'breastmilk' ? 'sữa mẹ' : 'sữa công thức'}`;
    case 'breast': {
      const min = Math.round((l.data.left_sec + l.data.right_sec) / 60);
      return l.ended_at ? `${min ? `${min} phút` : 'Dưới 1 phút'} (trái ${Math.round(l.data.left_sec / 60)}′ · phải ${Math.round(l.data.right_sec / 60)}′)` : 'Đang bú';
    }
    case 'sleep': {
      if (!l.ended_at) return 'Đang ngủ';
      const min = Math.round((new Date(l.ended_at).getTime() - new Date(l.started_at).getTime()) / 60000);
      return min >= 60 ? `${Math.floor(min / 60)} giờ ${min % 60} phút` : `${min} phút`;
    }
    case 'diaper':
      return l.data.wet && l.data.dirty ? 'Ướt và bẩn' : l.data.wet ? 'Ướt' : 'Bẩn';
    case 'pump':
      return `${l.data.ml_left + l.data.ml_right} ml (trái ${l.data.ml_left} · phải ${l.data.ml_right})`;
    case 'growth':
      return [l.data.weight_g && kg(l.data.weight_g), l.data.height_mm && cm(l.data.height_mm), l.data.head_mm && `vòng đầu ${cm(l.data.head_mm)}`].filter(Boolean).join(' · ');
  }
}

export function QuickLogSheet({ type, onClose, existing, startedAt, onSaved }: QuickLogProps) {
  const { store, child } = useFamily();
  const toast = useToast();
  const last = useMemo(() => {
    if (!type || !child) return null;
    return store
      .all('care_logs')
      .filter((l) => l.child_id === child.id && l.type === type)
      .sort((a, b) => b.started_at.localeCompare(a.started_at))[0] as any;
  }, [type, child, store]);

  const [time, setTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [note, setNote] = useState('');
  const [ml, setMl] = useState(120);
  const [milk, setMilk] = useState<'formula' | 'breastmilk'>('formula');
  const [mode, setMode] = useState<'timer' | 'manual'>('timer');
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [lastSide, setLastSide] = useState<'left' | 'right'>('left');
  const [wet, setWet] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [pl, setPl] = useState('');
  const [pr, setPr] = useState('');
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [head, setHead] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!type) return;
    const src: any = existing ?? null;
    // giấc ngủ nhập tay: mặc định 1 giờ trước để không ra giấc 0 phút
    const base = src?.started_at ?? startedAt ?? new Date(Date.now() - (type === 'sleep' ? 60 : 0) * 60_000).toISOString();
    setTime(toLocalInput(base));
    setEndTime(src?.ended_at ? toLocalInput(src.ended_at) : toLocalInput(new Date()));
    setNote(src?.note ?? '');
    setError(null);
    setMode(existing || startedAt ? 'manual' : 'timer');
    const d = src?.data ?? last?.data ?? {};
    if (type === 'bottle') {
      setMl(d.ml ?? 120);
      setMilk(d.milk ?? 'formula');
    }
    if (type === 'breast') {
      setLeft(src ? String(Math.round(d.left_sec / 60)) : '');
      setRight(src ? String(Math.round(d.right_sec / 60)) : '');
      // gợi ý bắt đầu bên còn lại so với lần trước
      setLastSide(src ? (d.last_side ?? 'left') : last?.data?.last_side === 'left' ? 'right' : 'left');
    }
    if (type === 'diaper') {
      setWet(src ? d.wet : true);
      setDirty(src ? d.dirty : false);
    }
    if (type === 'pump') {
      setPl(src ? String(d.ml_left) : '');
      setPr(src ? String(d.ml_right) : '');
    }
    if (type === 'growth') {
      setW(src?.data.weight_g ? String(src.data.weight_g / 1000) : '');
      setH(src?.data.height_mm ? String(src.data.height_mm / 10) : '');
      setHead(src?.data.head_mm ? String(src.data.head_mm / 10) : '');
    }
  }, [type, existing, startedAt, last]);

  if (!type || !child) return null;
  const isTimer = (type === 'breast' || type === 'sleep') && mode === 'timer' && !existing;
  const num = (s: string) => (s.trim() === '' ? 0 : Number(s.replace(',', '.')));

  async function save() {
    if (!type || !child) return;
    setError(null);
    const id = existing?.id ?? uid();
    const started_at = isTimer ? new Date().toISOString() : fromLocalInput(time);
    let data: any = {};
    let ended_at: string | null = null;
    switch (type) {
      case 'bottle':
        data = { ml, milk };
        break;
      case 'breast':
        data = isTimer ? { left_sec: 0, right_sec: 0, last_side: lastSide } : { left_sec: Math.round(num(left) * 60), right_sec: Math.round(num(right) * 60), last_side: lastSide };
        ended_at = isTimer ? null : fromLocalInput(endTime);
        if (!isTimer && data.left_sec + data.right_sec === 0) return setError('Nhập số phút bú ít nhất một bên');
        if (!isTimer) ended_at = new Date(new Date(started_at).getTime() + (data.left_sec + data.right_sec) * 1000).toISOString();
        break;
      case 'sleep':
        ended_at = isTimer ? null : fromLocalInput(endTime);
        if (ended_at && ended_at <= started_at) return setError('Giờ thức dậy phải sau giờ bắt đầu ngủ');
        break;
      case 'diaper':
        data = { wet, dirty };
        break;
      case 'pump':
        data = { ml_left: Math.round(num(pl)), ml_right: Math.round(num(pr)) };
        if (data.ml_left + data.ml_right === 0) return setError('Nhập số ml hút được');
        break;
      case 'growth':
        data = {
          ...(w ? { weight_g: Math.round(num(w) * 1000) } : {}),
          ...(h ? { height_mm: Math.round(num(h) * 10) } : {}),
          ...(head ? { head_mm: Math.round(num(head) * 10) } : {}),
        };
        break;
    }
    const record = { ...(existing ?? {}), id, child_id: child.id, type, started_at, ended_at, data, note: note.trim() || null, deleted_at: null };
    const parsed = CareLogSchema.safeParse(record);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Dữ liệu chưa hợp lệ');
    setSaving(true);
    const log = { ...record, ...parsed.data } as CareLog;
    await store.put('care_logs', log);
    if (log.type === 'breast' && isTimer) await startBreast(store, log, lastSide);
    setSaving(false);
    toast(isTimer ? (type === 'sleep' ? `Bắt đầu tính giờ ngủ cho ${child.name}` : 'Bắt đầu bấm giờ bú mẹ') : `Đã lưu ${LOG_LABEL[type].toLowerCase()}: ${logSummary(log)}`, 'success');
    onSaved?.(log);
    onClose();
  }

  async function remove() {
    if (!existing) return;
    const snapshot = existing;
    await store.remove('care_logs', snapshot.id);
    setRunning(snapshot.id, null);
    onClose();
    toast(`Đã xoá ${LOG_LABEL[snapshot.type].toLowerCase()}`, 'info', { label: 'Hoàn tác', run: () => void store.put('care_logs', { ...snapshot, deleted_at: null }) }, 5000);
  }

  const title = `${existing ? 'Sửa' : 'Ghi'} ${LOG_LABEL[type].toLowerCase()}`;
  return (
    <Sheet
      open={!!type}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex gap-2">
          {existing && (
            <Button variant="secondary" className="text-danger" onClick={() => void remove()} aria-label="Xoá bản ghi này">
              <Trash2 size={18} aria-hidden /> Xoá
            </Button>
          )}
          <Button size="lg" className="flex-1" onClick={() => void save()} loading={saving}>
            {isTimer ? (type === 'sleep' ? 'Bắt đầu ngủ' : 'Bắt đầu bú') : 'Lưu'}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {(type === 'breast' || type === 'sleep') && !existing && (
          <Segmented label="Cách ghi" value={mode} onChange={setMode} options={[{ value: 'timer', label: 'Bấm giờ' }, { value: 'manual', label: 'Nhập tay' }]} />
        )}

        {!isTimer && (
          <Field label={type === 'sleep' ? 'Bắt đầu ngủ' : type === 'growth' ? 'Ngày đo' : 'Thời gian'}>
            {(id) => <Input id={id} type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} max={toLocalInput(new Date())} />}
          </Field>
        )}

        {type === 'bottle' && (
          <>
            <Field label="Lượng sữa (ml)">
              {(id) => (
                <div className="flex items-center gap-3">
                  <Button variant="secondary" aria-label="Giảm 10 ml" onClick={() => setMl((v) => Math.max(10, v - 10))}>
                    −
                  </Button>
                  <Input id={id} inputMode="numeric" className="tabular text-center text-xl font-semibold" value={ml} onChange={(e) => setMl(Number(e.target.value.replace(/\D/g, '')) || 0)} />
                  <Button variant="secondary" aria-label="Tăng 10 ml" onClick={() => setMl((v) => Math.min(1000, v + 10))}>
                    +
                  </Button>
                </div>
              )}
            </Field>
            <div className="flex flex-wrap gap-2" aria-label="Chọn nhanh lượng sữa">
              {BOTTLE_CHIPS.map((v) => (
                <Chip key={v} active={ml === v} onClick={() => setMl(v)}>
                  {v} ml
                </Chip>
              ))}
            </div>
            <Segmented label="Loại sữa" value={milk} onChange={setMilk} options={[{ value: 'formula', label: 'Sữa công thức' }, { value: 'breastmilk', label: 'Sữa mẹ' }]} />
          </>
        )}

        {type === 'breast' && (
          <>
            <div>
              <p className="mb-1.5 text-[15px] font-medium">{isTimer ? 'Bắt đầu bên' : 'Bên bú sau cùng'}</p>
              <Segmented label="Bên bú" value={lastSide} onChange={setLastSide} options={[{ value: 'left', label: 'Trái' }, { value: 'right', label: 'Phải' }]} />
              {isTimer && last?.data?.last_side && <p className="mt-1.5 text-sm text-muted">Lần trước kết thúc bên {last.data.last_side === 'left' ? 'trái' : 'phải'}.</p>}
            </div>
            {!isTimer && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Bên trái (phút)">{(id) => <Input id={id} inputMode="numeric" value={left} onChange={(e) => setLeft(e.target.value)} placeholder="0" />}</Field>
                <Field label="Bên phải (phút)">{(id) => <Input id={id} inputMode="numeric" value={right} onChange={(e) => setRight(e.target.value)} placeholder="0" />}</Field>
              </div>
            )}
          </>
        )}

        {type === 'sleep' && !isTimer && (
          <Field label="Thức dậy">{(id) => <Input id={id} type="datetime-local" value={endTime} onChange={(e) => setEndTime(e.target.value)} />}</Field>
        )}
        {isTimer && <p className="rounded-2xl bg-leaf-soft p-3 text-[15px] text-leaf-deep">Đồng hồ vẫn chạy khi bạn tắt màn hình hoặc đóng app. Bấm “{type === 'sleep' ? 'Bé dậy' : 'Dừng'}” trên thanh bấm giờ để lưu.</p>}

        {type === 'diaper' && (
          <div className="flex gap-2" role="group" aria-label="Tình trạng tã">
            <Chip active={wet} onClick={() => setWet((v) => !v)} className="flex-1">
              Ướt
            </Chip>
            <Chip active={dirty} onClick={() => setDirty((v) => !v)} className="flex-1">
              Bẩn
            </Chip>
          </div>
        )}

        {type === 'pump' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bên trái (ml)">{(id) => <Input id={id} inputMode="numeric" value={pl} onChange={(e) => setPl(e.target.value)} placeholder="0" />}</Field>
            <Field label="Bên phải (ml)">{(id) => <Input id={id} inputMode="numeric" value={pr} onChange={(e) => setPr(e.target.value)} placeholder="0" />}</Field>
          </div>
        )}

        {type === 'growth' && (
          <div className="grid grid-cols-3 gap-3">
            <Field label="Cân nặng (kg)">{(id) => <Input id={id} inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} placeholder="6,2" />}</Field>
            <Field label="Chiều dài (cm)">{(id) => <Input id={id} inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} placeholder="61" />}</Field>
            <Field label="Vòng đầu (cm)">{(id) => <Input id={id} inputMode="decimal" value={head} onChange={(e) => setHead(e.target.value)} placeholder="40" />}</Field>
          </div>
        )}

        {!isTimer && <Field label="Ghi chú (không bắt buộc)">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />}</Field>}

        {error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[15px] font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  );
}
