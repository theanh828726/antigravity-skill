import { describe, expect, it } from 'vitest';
import { buildVaccinePlan, type VaccineDose } from '../src/vaccines';
import type { ChildVaccination } from '../src/schemas';

const S: VaccineDose[] = [
  { code: 'a1', group: 'Sơ sinh', disease: 'A', vaccine: 'VA', doseNo: 1, recommendedAgeDays: 0, source: 's' },
  { code: 'b1', group: '2 tháng', disease: 'B', vaccine: 'VB', doseNo: 1, recommendedAgeDays: 60, source: 's' },
  { code: 'c1', group: '12 tháng', disease: 'C', vaccine: 'VC', doseNo: 1, recommendedAgeDays: 365, source: 's' },
  { code: 'c2', group: '12 tháng', disease: 'C', vaccine: 'VC', doseNo: 2, recommendedAgeDays: 372, after: { code: 'c1', minDays: 7 }, source: 's' },
];
let n = 0;
const rec = (o: Partial<ChildVaccination>): ChildVaccination => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`, child_id: 'c', schedule_code: null, name: null, due_date: null,
  status: 'planned', given_at: null, vaccine_brand: null, lot_no: null, place: null, reaction: null, note: null, deleted_at: null, ...o,
});

describe('buildVaccinePlan', () => {
  const birth = '2026-01-01';
  it('tính ngày dự kiến và trạng thái theo hôm nay', () => {
    const p = buildVaccinePlan(birth, [], '2026-02-27', S);
    const by = Object.fromEntries(p.map((i) => [i.key, i]));
    expect(by.a1).toMatchObject({ dueDate: '2026-01-01', status: 'overdue', group: 'Sơ sinh' });
    expect(by.b1).toMatchObject({ dueDate: '2026-03-02', status: 'due' }); // còn 3 ngày
    expect(by.c1.status).toBe('upcoming');
  });
  it('đã tiêm / bỏ qua giữ nguyên trạng thái', () => {
    const p = buildVaccinePlan(birth, [rec({ schedule_code: 'a1', status: 'done', given_at: '2026-01-01' }), rec({ schedule_code: 'b1', status: 'skipped', note: 'đã tiêm 6in1' })], '2026-06-01', S);
    expect(p.find((i) => i.key === 'a1')!.status).toBe('done');
    expect(p.find((i) => i.key === 'b1')!.status).toBe('skipped');
  });
  it('mũi phụ thuộc tính từ ngày tiêm thực tế của mũi trước', () => {
    const p = buildVaccinePlan(birth, [rec({ schedule_code: 'c1', status: 'done', given_at: '2027-01-10' })], '2027-01-12', S);
    expect(p.find((i) => i.key === 'c2')).toMatchObject({ dueDate: '2027-01-17', status: 'due' });
  });
  it('ngày hẹn do bố mẹ chỉnh được ưu tiên', () => {
    const p = buildVaccinePlan(birth, [rec({ schedule_code: 'b1', due_date: '2026-03-20' })], '2026-02-01', S);
    expect(p.find((i) => i.key === 'b1')!.dueDate).toBe('2026-03-20');
  });
  it('mũi dịch vụ tự thêm nằm trong danh sách, sắp theo ngày; bản ghi đã xoá bị bỏ', () => {
    const r = rec({ name: 'Cúm mũi 1', due_date: '2026-07-01' });
    const p = buildVaccinePlan(birth, [r, rec({ name: 'Xoá', due_date: '2026-07-02', deleted_at: '2026-06-01T00:00:00Z' })], '2026-06-01', S);
    const custom = p.filter((i) => i.scheduleCode === null);
    expect(custom).toHaveLength(1);
    expect(custom[0]).toMatchObject({ key: r.id, title: 'Cúm mũi 1', group: '6 tháng', status: 'upcoming' });
    const dates = p.map((i) => i.dueDate);
    expect([...dates].sort()).toEqual(dates);
  });
  it('mũi dịch vụ đã tiêm dùng ngày tiêm làm mốc', () => {
    const r = rec({ name: 'Phế cầu', status: 'done', given_at: '2026-03-05' });
    const p = buildVaccinePlan(birth, [r], '2026-06-01', S);
    expect(p.find((i) => i.key === r.id)).toMatchObject({ dueDate: '2026-03-05', status: 'done', group: '2 tháng' });
  });
});

describe('graceDays và lịch TCMR thật', () => {
  it('mũi có graceDays vẫn "Đến hạn" trong khoảng cho phép', () => {
    const G: VaccineDose[] = [{ code: 'g', group: 'Sơ sinh', disease: 'X', vaccine: 'X', doseNo: 0, recommendedAgeDays: 0, graceDays: 30, source: 's' }];
    expect(buildVaccinePlan('2026-01-01', [], '2026-01-20', G)[0].status).toBe('due');
    expect(buildVaccinePlan('2026-01-01', [], '2026-02-05', G)[0].status).toBe('overdue');
  });
  it('TCMR_SCHEDULE: mã duy nhất, mũi phụ thuộc trỏ tới mã có trước, mỗi mũi có nguồn', async () => {
    const { TCMR_SCHEDULE } = await import('../src/vaccineSchedule');
    const codes = TCMR_SCHEDULE.map((d) => d.code);
    expect(new Set(codes).size).toBe(codes.length);
    TCMR_SCHEDULE.forEach((d, i) => {
      expect(d.source.length).toBeGreaterThan(10);
      if (d.after) expect(codes.slice(0, i)).toContain(d.after.code);
    });
    const plan = buildVaccinePlan('2026-01-01', [], '2026-01-01');
    expect(plan[0].dueDate).toBe('2026-01-01');
    expect(plan.at(-1)!.scheduleCode).toBe('je3');
  });
});
