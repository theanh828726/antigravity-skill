import { useEffect, useId, useState } from 'react';
import { ChildVaccinationSchema, can, localDate, VACCINE_NAME_SUGGESTIONS, VACCINE_STATUS_LABEL, type ChildVaccination, type VaccineItem } from '@mam/shared';
import { useFamily } from '../../lib/family';
import { ddmmyyyy, uid } from '../../lib/format';
import { Badge, Button, Chip, Field, Input, Segmented, Sheet, Textarea, useToast } from '../ui';
import { STATUS_TONE } from './status';
import { RedFlags } from './RedFlags';

type Status = 'planned' | 'done' | 'skipped';

/**
 * Nhập / sửa một dòng sổ tiêm. item = null + adding = true để thêm mới.
 * Bố/Mẹ ghi được; Người chăm chỉ xem.
 */
export function VaccineSheet({ item, adding, onClose }: { item: VaccineItem | null; adding?: boolean; onClose: () => void }) {
  const { store, child, role, today } = useFamily();
  const toast = useToast();
  const listId = useId();
  const open = !!item || !!adding;
  const rec = item?.record ?? null;
  const editable = can(role, 'editVaccines');
  const [status, setStatus] = useState<Status>('done');
  const [name, setName] = useState('');
  const [due, setDue] = useState('');
  const [given, setGiven] = useState('');
  const [brand, setBrand] = useState('');
  const [lot, setLot] = useState('');
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [temp, setTemp] = useState('');
  const [swelling, setSwelling] = useState(false);
  const [fussy, setFussy] = useState(false);
  const [other, setOther] = useState('');
  const [nextOn, setNextOn] = useState(false);
  const [nextName, setNextName] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  function reset(r: ChildVaccination | null) {
    setStatus(r?.status ?? 'done');
    setName(r?.name ?? '');
    setDue(r?.due_date ?? '');
    setGiven(r?.given_at ?? localDate());
    setBrand(r?.vaccine_brand ?? '');
    setLot(r?.lot_no ?? '');
    setPlace(r?.place ?? lastPlace());
    setNote(r?.note ?? '');
    setTemp(r?.reaction?.temp_c != null ? String(r.reaction.temp_c).replace('.', ',') : '');
    setSwelling(r?.reaction?.swelling ?? false);
    setFussy(r?.reaction?.fussy ?? false);
    setOther(r?.reaction?.other ?? '');
    setNextOn(false);
    setNextName('');
    setNextDate('');
    setError(null);
  }
  useEffect(() => {
    if (open) reset(rec);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item, adding]);

  function lastPlace() {
    return store.all('child_vaccinations').filter((v) => v.place).sort((a, b) => (b.given_at ?? '').localeCompare(a.given_at ?? ''))[0]?.place ?? '';
  }

  if (!open || !child) return null;

  /** Lưu; trả về true khi thành công */
  async function save(): Promise<boolean> {
    if (!child) return false;
    setError(null);
    const t = temp.trim() ? Number(temp.replace(',', '.')) : null;
    if (t !== null && (Number.isNaN(t) || t < 34 || t > 43)) return fail('Nhiệt độ nên trong khoảng 34–43°C');
    if (status === 'done' && given > today) return fail('Ngày tiêm không được ở tương lai');
    if (status === 'done' && given < child.birth_date) return fail('Ngày tiêm trước ngày sinh của bé');
    if (nextOn && !nextName.trim()) return fail('Nhập tên mũi hẹn tiếp theo');
    if (nextOn && !nextDate) return fail('Chọn ngày hẹn mũi tiếp theo');
    const hasReaction = status === 'done' && (t !== null || swelling || fussy || other.trim());
    const record = {
      ...(rec ?? {}),
      id: rec?.id ?? uid(),
      child_id: child.id,
      name,
      due_date: status === 'done' ? (rec?.due_date ?? null) : due || null,
      status,
      given_at: status === 'done' ? given || null : null,
      vaccine_brand: status === 'done' ? brand.trim() || null : null,
      lot_no: status === 'done' ? lot.trim() || null : null,
      place: status === 'done' ? place.trim() || null : null,
      reaction: hasReaction ? { temp_c: t, swelling, fussy, other: other.trim() || null, noted_at: rec?.reaction?.noted_at ?? new Date().toISOString() } : null,
      note: note.trim() || null,
      deleted_at: null,
    };
    const parsed = ChildVaccinationSchema.safeParse(record);
    if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ');
    await store.put('child_vaccinations', { ...record, ...parsed.data } as ChildVaccination);
    if (nextOn) {
      await store.put('child_vaccinations', {
        id: uid(), child_id: child.id, name: nextName.trim(), due_date: nextDate, status: 'planned', given_at: null,
        vaccine_brand: null, lot_no: null, place: null, reaction: null, note: null, deleted_at: null,
      });
    }
    toast(nextOn ? `Đã lưu ${parsed.data.name} và lịch hẹn ${nextName.trim()}` : `Đã lưu ${parsed.data.name}`, 'success');
    return true;
  }
  function fail(msg: string) {
    setError(msg);
    return false;
  }

  async function remove() {
    if (!rec) return;
    const snapshot = rec;
    await store.remove('child_vaccinations', rec.id);
    onClose();
    toast(`Đã xoá ${snapshot.name}`, 'info', { label: 'Hoàn tác', run: () => void store.put('child_vaccinations', { ...snapshot, deleted_at: null }) }, 5000);
  }

  const footer = editable ? (
    <div className="flex gap-2">
      {adding && (
        <Button variant="secondary" className="flex-1" onClick={() => void save().then((ok) => ok && reset(null))}>
          Lưu & nhập tiếp
        </Button>
      )}
      <Button size="lg" className="flex-1" onClick={() => void save().then((ok) => ok && onClose())}>
        Lưu
      </Button>
    </div>
  ) : undefined;

  return (
    <Sheet open={open} onClose={onClose} title={adding ? 'Thêm từ sổ tiêm' : (rec?.name ?? '')} footer={footer}>
      <div className="flex flex-col gap-5">
        {item && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-paper p-3.5 text-[15px]">
            <Badge tone={STATUS_TONE[item.status]}>{VACCINE_STATUS_LABEL[item.status]}</Badge>
            <span>
              {item.status === 'done' ? 'Ngày tiêm' : 'Ngày hẹn'}: <span className="tabular font-semibold">{ddmmyyyy(item.date)}</span>
            </span>
            <span className="text-muted">· lúc bé {item.group.toLowerCase()}</span>
          </div>
        )}

        {!editable ? (
          <>
            {rec && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px]">
                {rec.vaccine_brand && (<><dt className="text-muted">Vắc xin</dt><dd>{rec.vaccine_brand}</dd></>)}
                {rec.lot_no && (<><dt className="text-muted">Số lô</dt><dd>{rec.lot_no}</dd></>)}
                {rec.place && (<><dt className="text-muted">Nơi tiêm</dt><dd>{rec.place}</dd></>)}
                {rec.note && (<><dt className="text-muted">Ghi chú</dt><dd>{rec.note}</dd></>)}
              </dl>
            )}
            <p className="text-sm text-muted">Chỉ Bố/Mẹ được ghi hoặc sửa sổ tiêm.</p>
          </>
        ) : (
          <>
            <Field label="Tên mũi tiêm" hint="Ghi như trong sổ, ví dụ “5 trong 1 — mũi 2”.">
              {(id) => (
                <>
                  <Input id={id} list={listId} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" />
                  <datalist id={listId}>
                    {VACCINE_NAME_SUGGESTIONS.map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </>
              )}
            </Field>
            <Segmented label="Trạng thái" value={status} onChange={setStatus} options={[{ value: 'done', label: 'Đã tiêm' }, { value: 'planned', label: 'Lịch hẹn' }, { value: 'skipped', label: 'Bỏ qua' }]} />

            {status === 'planned' && (
              <Field label="Ngày hẹn tiêm" hint="Mầm nhắc Bố/Mẹ trước 3 ngày và 1 ngày, lúc 8 giờ sáng.">
                {(id) => <Input id={id} type="date" value={due} min={child.birth_date} onChange={(e) => setDue(e.target.value)} />}
              </Field>
            )}
            {status === 'skipped' && (
              <>
                <Field label="Ngày hẹn ban đầu">{(id) => <Input id={id} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}</Field>
                <p className="rounded-xl bg-amber-soft px-3 py-2 text-[15px] text-amber">Ghi rõ lý do bỏ qua ở ô Ghi chú (ví dụ: bác sĩ cho hoãn, đã tiêm loại vắc xin khác).</p>
              </>
            )}

            {status === 'done' && (
              <>
                <Field label="Ngày tiêm">{(id) => <Input id={id} type="date" value={given} min={child.birth_date} max={today} onChange={(e) => setGiven(e.target.value)} />}</Field>
                <Field label="Tên vắc xin / hãng (không bắt buộc)">{(id) => <Input id={id} value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={120} />}</Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Số lô">{(id) => <Input id={id} value={lot} onChange={(e) => setLot(e.target.value)} maxLength={60} />}</Field>
                  <Field label="Nơi tiêm">{(id) => <Input id={id} value={place} onChange={(e) => setPlace(e.target.value)} maxLength={160} />}</Field>
                </div>

                <fieldset className="flex flex-col gap-3 rounded-2xl border border-line p-3.5">
                  <legend className="px-1 text-[15px] font-semibold">Phản ứng sau tiêm</legend>
                  <Field label="Nhiệt độ cao nhất (°C)">{(id) => <Input id={id} inputMode="decimal" value={temp} onChange={(e) => setTemp(e.target.value)} placeholder="37,5" />}</Field>
                  <div className="flex gap-2">
                    <Chip active={swelling} onClick={() => setSwelling((v) => !v)} className="flex-1">
                      Sưng chỗ tiêm
                    </Chip>
                    <Chip active={fussy} onClick={() => setFussy((v) => !v)} className="flex-1">
                      Quấy khóc
                    </Chip>
                  </div>
                  <Field label="Khác">{(id) => <Input id={id} value={other} onChange={(e) => setOther(e.target.value)} maxLength={300} />}</Field>
                  <RedFlags />
                </fieldset>

                {!rec && (
                  <div className="flex flex-col gap-3 rounded-2xl border border-line p-3.5">
                    <label className="flex min-h-11 items-center gap-3">
                      <input type="checkbox" className="h-5 w-5 accent-[var(--leaf)]" checked={nextOn} onChange={(e) => { setNextOn(e.target.checked); if (e.target.checked && !nextName) setNextName(name); }} />
                      <span className="font-medium">Sổ có hẹn mũi tiếp theo</span>
                    </label>
                    {nextOn && (
                      <div className="flex flex-col gap-3">
                        <Field label="Mũi hẹn">{(id) => <Input id={id} list={listId} value={nextName} onChange={(e) => setNextName(e.target.value)} maxLength={120} autoComplete="off" />}</Field>
                        <Field label="Ngày hẹn">{(id) => <Input id={id} type="date" value={nextDate} min={today} onChange={(e) => setNextDate(e.target.value)} />}</Field>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            <Field label="Ghi chú">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />}</Field>
            {error && (
              <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[15px] font-medium text-danger">
                {error}
              </p>
            )}
            {rec && (
              <Button variant="ghost" className="text-danger" onClick={() => void remove()}>
                Xoá dòng này khỏi sổ
              </Button>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}
