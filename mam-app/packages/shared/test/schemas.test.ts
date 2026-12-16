import { describe, expect, it } from 'vitest';
import { BLOOD_TYPES, BLOOD_TYPE_LABEL, CareLogSchema, CareTaskSchema, ChildSchema } from '../src/schemas';

const base = { id: '0b8f6d4e-6c1e-4b3a-9a4f-2f1d1c0b9a77', child_id: '1b8f6d4e-6c1e-4b3a-9a4f-2f1d1c0b9a77', started_at: '2026-12-16T07:00:00+07:00', ended_at: null, note: null, deleted_at: null };

describe('schemas', () => {
  it('bottle hợp lệ, ml âm bị từ chối', () => {
    expect(CareLogSchema.safeParse({ ...base, type: 'bottle', data: { ml: 120, milk: 'formula' } }).success).toBe(true);
    expect(CareLogSchema.safeParse({ ...base, type: 'bottle', data: { ml: -5, milk: 'formula' } }).success).toBe(false);
  });
  it('growth cần ít nhất một số đo', () => {
    expect(CareLogSchema.safeParse({ ...base, type: 'growth', data: {} }).success).toBe(false);
    expect(CareLogSchema.safeParse({ ...base, type: 'growth', data: { weight_g: 6000 } }).success).toBe(true);
  });
  it('ended_at trước started_at bị từ chối', () => {
    expect(CareLogSchema.safeParse({ ...base, type: 'sleep', data: {}, ended_at: '2026-12-16T06:00:00+07:00' }).success).toBe(false);
  });
  it('task giờ HH:MM', () => {
    const t = { id: base.id, family_id: base.child_id, child_id: base.child_id, date: '2026-12-16', time: '7:00', shift: 'morning', type: 'bottle', title: 'Bú', assignee_id: null, template_id: null, done_at: null, done_by: null, log_id: null, note: null, deleted_at: null };
    expect(CareTaskSchema.safeParse(t).success).toBe(false);
    expect(CareTaskSchema.safeParse({ ...t, time: '07:00' }).success).toBe(true);
  });
  describe('hồ sơ bé: nhóm máu, chiều dài lúc sinh, dị ứng', () => {
    const child = { id: base.id, family_id: base.child_id, name: 'Bin', birth_date: '2026-10-12', deleted_at: null };
    it('không bắt buộc: thiếu thì là null', () => {
      const r = ChildSchema.parse(child);
      expect([r.blood_type, r.birth_length_mm, r.allergies]).toEqual([null, null, null]);
    });
    it('nhận đủ 8 nhóm máu ABO/Rh, từ chối giá trị lạ', () => {
      for (const b of BLOOD_TYPES) expect(ChildSchema.safeParse({ ...child, blood_type: b }).success).toBe(true);
      expect(ChildSchema.safeParse({ ...child, blood_type: 'C+' }).success).toBe(false);
      expect(BLOOD_TYPES.map((b) => BLOOD_TYPE_LABEL[b])).toContain('O Rh+');
    });
    it('chiều dài lúc sinh 20–65 cm (lưu theo mm)', () => {
      expect(ChildSchema.safeParse({ ...child, birth_length_mm: 495 }).success).toBe(true);
      expect(ChildSchema.safeParse({ ...child, birth_length_mm: 150 }).success).toBe(false);
      expect(ChildSchema.safeParse({ ...child, birth_length_mm: 700 }).success).toBe(false);
      expect(ChildSchema.safeParse({ ...child, birth_length_mm: 49.5 }).success).toBe(false);
    });
    it('dị ứng: cắt khoảng trắng, chuỗi rỗng thành null, tối đa 300 ký tự', () => {
      expect(ChildSchema.parse({ ...child, allergies: '  đạm sữa bò  ' }).allergies).toBe('đạm sữa bò');
      expect(ChildSchema.parse({ ...child, allergies: '   ' }).allergies).toBeNull();
      const long = ChildSchema.safeParse({ ...child, allergies: 'x'.repeat(301) });
      expect(long.success).toBe(false);
    });
  });
});
