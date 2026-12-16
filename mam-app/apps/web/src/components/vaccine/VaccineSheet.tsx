import { useEffect, useState } from 'react';
import { ChildVaccinationSchema, can, localDate, VACCINE_STATUS_LABEL, type ChildVaccination, type PlanItem } from '@mam/shared';
import { useFamily } from '../../lib/family';
import { ddmmyyyy, uid } from '../../lib/format';
import { Badge, Button, Chip, Field, Input, Segmented, Sheet, Textarea, useToast } from '../ui';
import { STATUS_TONE } from './status';
import { RedFlags } from './RedFlags';

type Status = 'planned' | 'done' | 'skipped';

/**
 * Xem / ghi một mũi tiêm. item = null và custom = true để thêm mũi dịch vụ.
 * Người chăm chỉ xem; Bố/Mẹ ghi đã tiêm, hẹn ngày, bỏ qua, phản ứng sau tiêm.
 */
export function VaccineSheet({ item, custom, onClose }: { item: PlanItem | null; custom?: boolean; onClose: () => void }) {
  const { store, child, role, today } = useFamily();
  const toast = useToast();
  const open = !!item || !!custom;
  const rec = item?.record ?? null;
  const editable = can(role, 'editVaccines');
  const [status, setStatus] = useState<Status>('planned');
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
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(rec?.status ?? 'planned');
    setName(rec?.name ?? '');
    setDue(rec?.due_date ?? '');
    setGiven(rec?.given_at ?? localDate());
    setBrand(rec?.vaccine_brand ?? '');
    setLot(rec?.lot_no ?? '');
    setPlace(rec?.place ?? lastPlace());
    setNote(rec?.note ?? '');
    setTemp(rec?.reaction?.temp_c != null ? String(rec.reaction.temp_c).replace('.', ',') : '');
    setSwelling(rec?.reaction?.swelling ?? false);
    setFussy(rec?.reaction?.fussy ?? false);
    setOther(rec?.reaction?.other ?? '');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item, custom]);

  function lastPlace() {
    return (
      store
        .all('child_vaccinations')
        .filter((v) => v.place)
        .sort((a, b) => (b.given_at ?? '').localeCompare(a.given_at ?? ''))[0]?.place ?? ''
    );
  }

  if (!open || !child) return null;
  const dose = item?.dose ?? null;

  async function save() {
    if (!child) return;
    setError(null);
    const t = temp.trim() ? Number(temp.replace(',', '.')) : null;
    if (t !== null && (Number.isNaN(t) || t < 34 || t > 43)) return setError('Nhiệt độ nên trong khoảng 34–43°C');
    const hasReaction = status === 'done' && (t !== null || swelling || fussy || other.trim());
    const record = {
      ...(rec ?? {}),
      id: rec?.id ?? uid(),
      child_id: child.id,
      schedule_code: item?.scheduleCode ?? null,
      name: item?.scheduleCode ? null : name.trim() || null,
      due_date: due || null,
      status,
      given_at: status === 'done' ? given || null : null,
      vaccine_brand: status === 'done' ? brand.trim() || null : null,
      lot_no: status === 'done' ? lot.trim() || null : null,
      place: status === 'done' ? place.trim() || null : null,
      reaction: hasReaction ? { temp_c: t, swelling, fussy, other: other.trim() || null, noted_at: rec?.reaction?.noted_at ?? new Date().toISOString() } : null,
      note: note.trim() || null,
      deleted_at: null,
    };
    if (status === 'done' && given > today) return setError('Ngày tiêm không được ở tương lai');
    const parsed = ChildVaccinationSchema.safeParse(record);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ');
    await store.put('child_vaccinations', { ...record, ...parsed.data } as ChildVaccination);
    toast(status === 'done' ? `Đã ghi: ${item?.title ?? name}` : 'Đã lưu', 'success');
    onClose();
  }

  async function reset() {
    if (!rec) return;
    const snapshot = rec;
    await store.remove('child_vaccinations', rec.id);
    onClose();
    toast(item?.scheduleCode ? 'Đã đặt lại mũi tiêm về lịch mặc định' : 'Đã xoá mũi tiêm', 'info', { label: 'Hoàn tác', run: () => void store.put('child_vaccinations', { ...snapshot, deleted_at: null }) }, 5000);
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={custom ? 'Thêm mũi tiêm dịch vụ' : (item?.title ?? '')}
      footer={
        editable ? (
          <Button size="lg" onClick={() => void save()}>
            Lưu
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-5">
        {item && (
          <div className="rounded-2xl border border-line bg-paper p-3.5">
            <div className="flex items-center gap-2">
              <Badge tone={STATUS_TONE[item.status]}>{statusText(item)}</Badge>
              <span className="text-sm text-muted">{item.group}</span>
            </div>
            {item.subtitle && <p className="mt-2 text-[15px]">Phòng: {item.subtitle}</p>}
            <p className="mt-1 text-[15px]">
              {item.status === 'done' ? 'Ngày tiêm' : 'Ngày dự kiến'}: <span className="tabular font-semibold">{ddmmyyyy(item.dueDate)}</span>
            </p>
            {dose?.note && <p className="mt-1 text-sm text-muted">{dose.note}</p>}
            {dose && <p className="mt-2 text-xs text-muted">Nguồn: {dose.source.split(' — http')[0]}</p>}
          </div>
        )}

        {!editable ? (
          <>
            {rec?.status === 'done' && (
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[15px]">
                {rec.vaccine_brand && (<><dt className="text-muted">Vắc xin</dt><dd>{rec.vaccine_brand}</dd></>)}
                {rec.lot_no && (<><dt className="text-muted">Số lô</dt><dd>{rec.lot_no}</dd></>)}
                {rec.place && (<><dt className="text-muted">Nơi tiêm</dt><dd>{rec.place}</dd></>)}
              </dl>
            )}
            <p className="text-sm text-muted">Chỉ Bố/Mẹ được ghi hoặc sửa lịch tiêm.</p>
          </>
        ) : (
          <>
            {custom || !item?.scheduleCode ? (
              <Field label="Tên mũi tiêm" hint="Ví dụ: Phế cầu (PCV) mũi 1, Cúm mũi 1…">
                {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />}
              </Field>
            ) : null}
            <Segmented label="Trạng thái" value={status} onChange={setStatus} options={[{ value: 'planned', label: 'Chưa tiêm' }, { value: 'done', label: 'Đã tiêm' }, { value: 'skipped', label: 'Bỏ qua' }]} />

            {status === 'planned' && (
              <Field label={item?.scheduleCode ? 'Ngày hẹn (nếu khác lịch)' : 'Ngày hẹn tiêm'} hint={item?.scheduleCode ? 'Để trống để dùng ngày theo lịch.' : undefined}>
                {(id) => <Input id={id} type="date" value={due} onChange={(e) => setDue(e.target.value)} />}
              </Field>
            )}
            {status === 'skipped' && <p className="rounded-xl bg-amber-soft px-3 py-2 text-[15px] text-amber">Dùng khi bé tiêm vắc xin thay thế (ví dụ 6 trong 1 dịch vụ) hoặc theo chỉ định của bác sĩ. Ghi rõ lý do bên dưới.</p>}

            {status === 'done' && (
              <>
                <Field label="Ngày tiêm">{(id) => <Input id={id} type="date" value={given} max={today} onChange={(e) => setGiven(e.target.value)} />}</Field>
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
              </>
            )}
            <Field label="Ghi chú">{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} />}</Field>
            {error && (
              <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-[15px] font-medium text-danger">
                {error}
              </p>
            )}
            {rec && (
              <Button variant="ghost" className="text-danger" onClick={() => void reset()}>
                {item?.scheduleCode ? 'Đặt lại theo lịch' : 'Xoá mũi tiêm này'}
              </Button>
            )}
          </>
        )}
      </div>
    </Sheet>
  );
}

export const statusText = (i: PlanItem) => VACCINE_STATUS_LABEL[i.status];
