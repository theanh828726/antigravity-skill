import type { CareLog } from './schemas';
import { addDays, dayStart } from './time';

export interface DaySummary {
  bottleMl: number;
  bottleCount: number;
  breastCount: number;
  breastMin: number;
  sleepMin: number;
  sleepCount: number;
  wet: number;
  dirty: number;
  diaperCount: number;
  pumpMl: number;
  /** Số đo tăng trưởng ghi trong ngày (bản mới nhất), null nếu không đo */
  lastGrowth: { weight_g?: number; height_mm?: number; head_mm?: number } | null;
}

const live = (logs: CareLog[]) => logs.filter((l) => !l.deleted_at);

export function daySummary(logs: CareLog[], date: string): DaySummary {
  const start = dayStart(date).getTime();
  const end = dayStart(addDays(date, 1)).getTime();
  const s: DaySummary = { bottleMl: 0, bottleCount: 0, breastCount: 0, breastMin: 0, sleepMin: 0, sleepCount: 0, wet: 0, dirty: 0, diaperCount: 0, pumpMl: 0, lastGrowth: null };
  let growthAt = -Infinity;
  let breastSec = 0;
  let sleepMs = 0;
  for (const l of live(logs)) {
    const t = new Date(l.started_at).getTime();
    if (l.type === 'sleep') {
      if (!l.ended_at) continue;
      const a = Math.max(t, start);
      const b = Math.min(new Date(l.ended_at).getTime(), end);
      if (b > a) {
        sleepMs += b - a;
        s.sleepCount++;
      }
      continue;
    }
    if (t < start || t >= end) continue;
    switch (l.type) {
      case 'bottle':
        s.bottleMl += l.data.ml;
        s.bottleCount++;
        break;
      case 'breast':
        s.breastCount++;
        breastSec += l.data.left_sec + l.data.right_sec;
        break;
      case 'diaper':
        s.diaperCount++;
        if (l.data.wet) s.wet++;
        if (l.data.dirty) s.dirty++;
        break;
      case 'pump':
        s.pumpMl += l.data.ml_left + l.data.ml_right;
        break;
      case 'growth':
        if (t > growthAt) {
          growthAt = t;
          s.lastGrowth = { ...l.data };
        }
        break;
    }
  }
  s.breastMin = Math.round(breastSec / 60);
  s.sleepMin = Math.round(sleepMs / 60000);
  return s;
}

export interface DayPoint {
  date: string;
  bottleMl: number;
  sleepMin: number;
  diapers: number;
}

/** 7 ngày kết thúc ở endDate */
export function weekSeries(logs: CareLog[], endDate: string): DayPoint[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(endDate, i - 6);
    const s = daySummary(logs, date);
    return { date, bottleMl: s.bottleMl, sleepMin: s.sleepMin, diapers: s.diaperCount };
  });
}

/** Các lần đo tăng trưởng, mới nhất trước */
export function growthHistory(logs: CareLog[]) {
  return live(logs)
    .filter((l): l is Extract<CareLog, { type: 'growth' }> => l.type === 'growth')
    .sort((a, b) => b.started_at.localeCompare(a.started_at))
    .map((l) => ({ id: l.id, at: l.started_at, ...l.data }));
}
