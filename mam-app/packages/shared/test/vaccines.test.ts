import { describe, expect, it } from 'vitest';
import { buildVaccineBook, vaccineAttention, VACCINE_NAME_SUGGESTIONS } from '../src/vaccines';
import { ChildVaccinationSchema, type ChildVaccination } from '../src/schemas';

let n = 0;
const rec = (o: Partial<ChildVaccination>): ChildVaccination => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, child_id: 'c', name: 'Mũi', due_date: null,
  status: 'planned', given_at: null, vaccine_brand: null, lot_no: null, place: null, reaction: null, note: null, deleted_at: null, ...o,
});
const birth = '2026-01-01';

describe('buildVaccineBook — sổ tiêm do bố mẹ nhập', () => {
  it('sổ trống thì không tự sinh mũi nào', () => {
    expect(buildVaccineBook(birth, [], '2026-06-01')).toEqual([]);
  });
  it('mũi đã tiêm dùng ngày tiêm làm mốc và nhóm theo tuổi lúc tiêm', () => {
    const r = rec({ name: '5 trong 1 — mũi 1', status: 'done', given_at: '2026-03-05' });
    expect(buildVaccineBook(birth, [r], '2026-06-01')[0]).toMatchObject({ key: r.id, title: '5 trong 1 — mũi 1', date: '2026-03-05', status: 'done', group: '2 tháng' });
  });
  it('lịch hẹn: quá hẹn / sắp đến hẹn (≤ 7 ngày) / đã hẹn', () => {
    const today = '2026-06-10';
    const items = buildVaccineBook(birth, [rec({ due_date: '2026-06-09' }), rec({ due_date: '2026-06-17' }), rec({ due_date: '2026-06-18' })], today);
    expect(items.map((i) => i.status)).toEqual(['overdue', 'due', 'upcoming']);
  });
  it('bỏ qua giữ nguyên trạng thái; bản ghi đã xoá bị bỏ; sắp theo ngày', () => {
    const items = buildVaccineBook(birth, [
      rec({ due_date: '2026-08-01' }),
      rec({ status: 'skipped', due_date: '2026-05-01', note: 'Bác sĩ hoãn' }),
      rec({ due_date: '2026-04-01', deleted_at: '2026-03-01T00:00:00Z' }),
    ], '2026-06-01');
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ date: '2026-05-01', status: 'skipped' });
    expect(items[1].status).toBe('upcoming');
  });
  it('vaccineAttention chỉ lấy mũi quá hẹn hoặc sắp đến hẹn', () => {
    const items = buildVaccineBook(birth, [rec({ due_date: '2026-06-09' }), rec({ due_date: '2026-07-30' }), rec({ status: 'done', given_at: '2026-06-01' })], '2026-06-10');
    expect(vaccineAttention(items).map((i) => i.status)).toEqual(['overdue']);
  });
  it('gợi ý tên vắc xin không trùng lặp', () => {
    expect(new Set(VACCINE_NAME_SUGGESTIONS).size).toBe(VACCINE_NAME_SUGGESTIONS.length);
  });
});

describe('ChildVaccinationSchema', () => {
  const base = { id: '00000000-0000-4000-8000-000000000999', child_id: '00000000-0000-4000-8000-000000000998' };
  it('bắt buộc tên mũi', () => {
    const r = ChildVaccinationSchema.safeParse({ ...base, name: ' ', status: 'done', given_at: '2026-01-01' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0].message).toBe('Nhập tên mũi tiêm');
  });
  it('đã tiêm cần ngày tiêm; lịch hẹn cần ngày hẹn', () => {
    expect(ChildVaccinationSchema.safeParse({ ...base, name: 'BCG', status: 'done' }).error!.issues[0].message).toBe('Nhập ngày tiêm');
    expect(ChildVaccinationSchema.safeParse({ ...base, name: 'BCG', status: 'planned' }).error!.issues[0].message).toBe('Nhập ngày hẹn tiêm');
    expect(ChildVaccinationSchema.safeParse({ ...base, name: 'BCG', status: 'planned', due_date: '2026-02-01' }).success).toBe(true);
  });
});
