import { useState, type FormEvent } from 'react';
import { BLOOD_TYPES, BLOOD_TYPE_LABEL, ChildSchema, localDate, type BloodType, type Child } from '@mam/shared';
import { uid } from '../../lib/format';
import { Button, Field, Input, Segmented, Select, Textarea, cx } from '../ui';

export const CHILD_COLORS = ['#4E8B57', '#C8714E', '#4A6FA5', '#B5546A', '#2F8A8A', '#8E5BA6'];

/** Form thêm / sửa thông tin bé (dùng ở Bắt đầu và Gia đình) */
export function ChildForm({ familyId, initial, submitLabel, onSubmit }: { familyId: string; initial?: Child | null; submitLabel: string; onSubmit: (c: Child) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? '');
  const [birth, setBirth] = useState(initial?.birth_date ?? '');
  const [sex, setSex] = useState<'male' | 'female' | 'none'>(initial?.sex ?? 'none');
  const [weight, setWeight] = useState(initial?.birth_weight_g ? String(initial.birth_weight_g / 1000).replace('.', ',') : '');
  const [length, setLength] = useState(initial?.birth_length_mm ? String(initial.birth_length_mm / 10).replace('.', ',') : '');
  const [blood, setBlood] = useState<BloodType | ''>(initial?.blood_type ?? '');
  const [allergies, setAllergies] = useState(initial?.allergies ?? '');
  const [color, setColor] = useState(initial?.color ?? CHILD_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (birth && birth > localDate()) return setError('Ngày sinh không được ở tương lai');
    const w = weight.trim() ? Math.round(Number(weight.replace(',', '.')) * 1000) : null;
    if (w !== null && (Number.isNaN(w) || w < 300 || w > 7000)) return setError('Cân nặng lúc sinh nên trong khoảng 0,3–7 kg');
    const len = length.trim() ? Math.round(Number(length.replace(',', '.')) * 10) : null;
    if (len !== null && (Number.isNaN(len) || len < 200 || len > 650)) return setError('Chiều dài lúc sinh nên trong khoảng 20–65 cm');
    const parsed = ChildSchema.safeParse({
      ...(initial ?? {}),
      id: initial?.id ?? uid(),
      family_id: familyId,
      name,
      birth_date: birth,
      sex: sex === 'none' ? null : sex,
      birth_weight_g: w,
      birth_length_mm: len,
      blood_type: blood || null,
      allergies,
      color,
      deleted_at: null,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return setError(issue?.path[0] === 'birth_date' ? 'Chọn ngày sinh của bé' : (issue?.message ?? 'Thông tin chưa hợp lệ'));
    }
    setBusy(true);
    try {
      await onSubmit(parsed.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được, vui lòng thử lại');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Tên hoặc tên ở nhà của bé">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Ví dụ: Bin" required />}</Field>
      <Field label="Ngày sinh" hint="Dùng để tính tuổi của bé và chia mốc tuổi trong sổ tiêm.">
        {(id) => <Input id={id} type="date" value={birth} max={localDate()} onChange={(e) => setBirth(e.target.value)} required />}
      </Field>
      <div>
        <p className="mb-1.5 text-[15px] font-medium">Giới tính</p>
        <Segmented label="Giới tính" value={sex} onChange={setSex} options={[{ value: 'male', label: 'Bé trai' }, { value: 'female', label: 'Bé gái' }, { value: 'none', label: 'Không ghi' }]} />
      </div>
      <fieldset className="flex flex-col gap-4 rounded-2xl border border-line p-4">
        <legend className="px-1 text-sm font-semibold text-muted">Thông tin thêm (không bắt buộc)</legend>
        <Field label="Cân nặng lúc sinh (kg)">{(id) => <Input id={id} inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} placeholder="3,2" />}</Field>
        <Field label="Chiều dài lúc sinh (cm)">{(id) => <Input id={id} inputMode="decimal" value={length} onChange={(e) => setLength(e.target.value)} placeholder="49,5" />}</Field>
        <Field label="Nhóm máu" hint="Ghi theo giấy chứng sinh hoặc kết quả xét nghiệm.">
          {(id) => (
            <Select id={id} value={blood} onChange={(e) => setBlood(e.target.value as BloodType | '')}>
              <option value="">Chưa biết</option>
              {BLOOD_TYPES.map((b) => (
                <option key={b} value={b}>
                  {BLOOD_TYPE_LABEL[b]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Dị ứng" hint="Thức ăn, thuốc, chất bé bị dị ứng. Mọi người cùng chăm đều thấy dòng này.">
          {(id) => <Textarea id={id} value={allergies} onChange={(e) => setAllergies(e.target.value)} maxLength={300} placeholder="Ví dụ: đạm sữa bò, trứng" />}
        </Field>
      </fieldset>
      <div>
        <p className="mb-1.5 text-[15px] font-medium" id="child-color">
          Màu của bé
        </p>
        <div role="radiogroup" aria-labelledby="child-color" className="flex gap-3">
          {CHILD_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={`Màu ${c}`}
              onClick={() => setColor(c)}
              className={cx('h-10 w-10 rounded-full ring-offset-2 ring-offset-cream transition', color === c && 'ring-2 ring-ink')}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2.5 text-[15px] font-medium text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy} className="mt-2">
        {submitLabel}
      </Button>
    </form>
  );
}
