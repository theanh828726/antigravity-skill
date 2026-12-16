import { describe, expect, it } from 'vitest';
import { daySummary, weekSeries } from '../src/stats';
import type { CareLog } from '../src/schemas';

let n = 0;
function log(type: CareLog['type'], started_at: string, data: any, ended_at: string | null = null, deleted_at: string | null = null): CareLog {
  n++;
  return { id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, child_id: 'c', type, started_at, ended_at, data, note: null, deleted_at } as CareLog;
}

describe('daySummary', () => {
  const logs: CareLog[] = [
    log('bottle', '2026-12-16T00:00:00+07:00', { ml: 120, milk: 'formula' }),
    log('bottle', '2026-12-16T03:00:00+07:00', { ml: 90, milk: 'breastmilk' }),
    log('bottle', '2026-12-16T05:00:00+07:00', { ml: 500, milk: 'formula' }, null, '2026-12-16T05:01:00+07:00'),
    log('bottle', '2026-12-15T23:59:00+07:00', { ml: 60, milk: 'formula' }),
    log('breast', '2026-12-16T08:00:00+07:00', { left_sec: 600, right_sec: 300, last_side: 'right' }),
    log('sleep', '2026-12-15T21:00:00+07:00', {}, '2026-12-16T03:00:00+07:00'),
    log('sleep', '2026-12-16T13:00:00+07:00', {}, '2026-12-16T14:30:00+07:00'),
    log('sleep', '2026-12-16T20:00:00+07:00', {}, null),
    log('diaper', '2026-12-16T09:00:00+07:00', { wet: true, dirty: false }),
    log('diaper', '2026-12-16T10:00:00+07:00', { wet: true, dirty: true }),
    log('pump', '2026-12-16T11:00:00+07:00', { ml_left: 40, ml_right: 50 }),
    log('growth', '2026-12-10T09:00:00+07:00', { weight_g: 5800 }),
    log('growth', '2026-12-16T09:00:00+07:00', { weight_g: 6000, height_mm: 610 }),
  ];
  it('tổng hợp đúng, bỏ bản ghi đã xoá, tách giấc ngủ qua nửa đêm', () => {
    const s = daySummary(logs, '2026-12-16');
    expect(s.bottleMl).toBe(210);
    expect(s.bottleCount).toBe(2);
    expect(s.breastCount).toBe(1);
    expect(s.breastMin).toBe(15);
    expect(s.sleepMin).toBe(180 + 90);
    expect(s.sleepCount).toBe(2);
    expect(s.wet).toBe(2);
    expect(s.dirty).toBe(1);
    expect(s.diaperCount).toBe(2);
    expect(s.pumpMl).toBe(90);
    expect(s.lastGrowth).toEqual({ weight_g: 6000, height_mm: 610 });
  });
  it('ngày hôm trước nhận phần giấc ngủ trước nửa đêm', () => {
    const s = daySummary(logs, '2026-12-15');
    expect(s.sleepMin).toBe(180);
    expect(s.bottleMl).toBe(60);
    expect(s.lastGrowth).toBeNull();
  });
});

describe('weekSeries', () => {
  it('7 ngày, kết thúc ở endDate', () => {
    const w = weekSeries([log('bottle', '2026-12-16T10:00:00+07:00', { ml: 100, milk: 'formula' })], '2026-12-16');
    expect(w).toHaveLength(7);
    expect(w[0].date).toBe('2026-12-10');
    expect(w[6]).toMatchObject({ date: '2026-12-16', bottleMl: 100, sleepMin: 0, diapers: 0 });
  });
});
