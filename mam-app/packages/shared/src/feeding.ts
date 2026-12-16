import { HOUR } from './time';

function quantile(sorted: number[], q: number) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Dự đoán khoảng giờ cữ bú tiếp theo từ các cữ trong 48 giờ gần nhất.
 * Cần ít nhất 4 cữ (3 khoảng cách); khoảng = cữ cuối + [p25 ; p75] của khoảng cách.
 */
export function predictNextFeed(feeds: { started_at: string }[], now: Date = new Date()): { from: Date; to: Date } | null {
  const t = now.getTime();
  const times = feeds
    .map((f) => new Date(f.started_at).getTime())
    .filter((x) => x <= t && x >= t - 48 * HOUR)
    .sort((a, b) => a - b);
  if (times.length < 4) return null;
  const gaps = times.slice(1).map((x, i) => x - times[i]).sort((a, b) => a - b);
  const last = times[times.length - 1];
  return { from: new Date(last + quantile(gaps, 0.25)), to: new Date(last + quantile(gaps, 0.75)) };
}
