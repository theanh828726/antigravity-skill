import { describe, expect, it } from 'vitest';
import { addDays, atLocal, daysBetween, localDate, localTime } from '../src/time';
import { ageLabel, ageInMonths } from '../src/age';

describe('time (giờ Việt Nam)', () => {
  it('localDate theo giờ VN, không theo UTC', () => {
    expect(localDate(new Date('2026-12-15T17:30:00Z'))).toBe('2026-12-16');
    expect(localDate(new Date('2026-12-15T16:59:00Z'))).toBe('2026-12-15');
  });
  it('localTime HH:MM', () => {
    expect(localTime(new Date('2026-12-15T23:05:00Z'))).toBe('06:05');
  });
  it('addDays / daysBetween qua tháng, năm', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
  });
  it('atLocal tạo đúng thời điểm', () => {
    expect(atLocal('2026-12-16', '07:00').toISOString()).toBe('2026-12-16T00:00:00.000Z');
  });
});

describe('ageLabel', () => {
  it.each([
    ['2026-12-16', '2026-12-16', 'Mới sinh'],
    ['2026-12-10', '2026-12-16', '6 ngày'],
    ['2026-12-01', '2026-12-16', '2 tuần'],
    ['2026-09-29', '2026-12-16', '11 tuần'],
    ['2026-07-10', '2026-12-16', '5 tháng'],
    ['2025-01-20', '2026-12-16', '22 tháng'],
    ['2024-09-01', '2026-12-16', '2 tuổi 3 tháng'],
    ['2023-12-16', '2026-12-16', '3 tuổi'],
  ])('%s → %s = %s', (birth, today, label) => {
    expect(ageLabel(birth, today)).toBe(label);
  });
  it('ageInMonths theo lịch', () => {
    expect(ageInMonths('2026-01-31', '2026-02-28')).toBe(0);
    expect(ageInMonths('2026-01-31', '2026-03-01')).toBe(1);
    expect(ageInMonths('2026-01-15', '2027-01-15')).toBe(12);
  });
});
