import { addDays, dayStart, type CareLog } from '@mam/shared';
import { hhmm, duration } from '../lib/format';
import { TYPE_COLOR } from './icons';

const DAY = 24 * 3600_000;

/**
 * "Nhịp hôm nay": dải 24 giờ cho thấy giấc ngủ (thanh), cữ bú (chấm) và thay tã (vạch)
 * của một ngày, cùng vạch "bây giờ". Điểm nhận diện riêng của Mầm.
 */
export function DayRibbon({ logs, date, now = Date.now() }: { logs: CareLog[]; date: string; now?: number }) {
  const start = dayStart(date).getTime();
  const end = dayStart(addDays(date, 1)).getTime();
  const pct = (t: number) => `${(((Math.min(Math.max(t, start), end) - start) / DAY) * 100).toFixed(3)}%`;
  const width = (a: number, b: number) => `${(((Math.min(b, end) - Math.max(a, start)) / DAY) * 100).toFixed(3)}%`;

  const sleeps = logs.filter((l) => l.type === 'sleep').map((l) => ({ l, a: new Date(l.started_at).getTime(), b: l.ended_at ? new Date(l.ended_at).getTime() : now })).filter((s) => s.b > start && s.a < end);
  const feeds = logs.filter((l) => (l.type === 'bottle' || l.type === 'breast') && inDay(l.started_at));
  const diapers = logs.filter((l) => l.type === 'diaper' && inDay(l.started_at));
  function inDay(iso: string) {
    const t = new Date(iso).getTime();
    return t >= start && t < end;
  }
  const sleepMin = sleeps.reduce((s, x) => s + (Math.min(x.b, end) - Math.max(x.a, start)) / 60000, 0);
  const showNow = now >= start && now < end;
  const label = `Nhịp trong ngày: ${sleeps.length} giấc ngủ tổng ${duration(sleepMin)}, ${feeds.length} cữ bú, ${diapers.length} lần thay tã.`;

  return (
    <figure className="m-0" aria-label={label} role="img">
      <div className="relative h-16 overflow-hidden rounded-2xl border border-line bg-paper">
        {/* nền ngày / đêm: 18h–06h tô nhẹ */}
        <div className="absolute inset-y-0 left-0 w-1/4 bg-[color-mix(in_srgb,var(--t-sleep)_6%,transparent)]" aria-hidden />
        <div className="absolute inset-y-0 right-0 w-1/4 bg-[color-mix(in_srgb,var(--t-sleep)_6%,transparent)]" aria-hidden />
        {[6, 12, 18].map((h) => (
          <div key={h} className="absolute inset-y-0 w-px bg-line" style={{ left: `${(h / 24) * 100}%` }} aria-hidden />
        ))}
        {/* giấc ngủ */}
        {sleeps.map(({ l, a, b }) => (
          <div
            key={l.id}
            title={`Ngủ ${hhmm(new Date(a).toISOString())}–${l.ended_at ? hhmm(l.ended_at) : 'đang ngủ'}`}
            className="absolute top-2 h-5 rounded-full"
            style={{ left: pct(a), width: width(a, b), minWidth: 4, background: TYPE_COLOR.sleep, opacity: l.ended_at ? 0.85 : 0.55 }}
          />
        ))}
        {/* cữ bú */}
        {feeds.map((l) => (
          <span
            key={l.id}
            title={`${l.type === 'bottle' ? 'Bú bình' : 'Bú mẹ'} lúc ${hhmm(l.started_at)}`}
            className="absolute top-[34px] h-3 w-3 -translate-x-1/2 rounded-full ring-2 ring-paper"
            style={{ left: pct(new Date(l.started_at).getTime()), background: TYPE_COLOR[l.type] }}
          />
        ))}
        {/* thay tã */}
        {diapers.map((l) => (
          <span key={l.id} title={`Thay tã lúc ${hhmm(l.started_at)}`} className="absolute bottom-1.5 h-2.5 w-[3px] -translate-x-1/2 rounded-full" style={{ left: pct(new Date(l.started_at).getTime()), background: TYPE_COLOR.diaper }} />
        ))}
        {showNow && (
          <div className="absolute inset-y-0 w-0.5 -translate-x-1/2 bg-clay" style={{ left: pct(now) }} aria-hidden>
            <span className="absolute -top-0.5 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-clay" />
          </div>
        )}
      </div>
      <div className="tabular mt-1 flex justify-between px-0.5 text-xs text-muted" aria-hidden>
        <span>0h</span>
        <span>6h</span>
        <span>12h</span>
        <span>18h</span>
        <span>24h</span>
      </div>
      <figcaption className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
        <Legend color={TYPE_COLOR.sleep} shape="bar" text="Ngủ" />
        <Legend color={TYPE_COLOR.bottle} shape="dot" text="Bú bình" />
        <Legend color={TYPE_COLOR.breast} shape="dot" text="Bú mẹ" />
        <Legend color={TYPE_COLOR.diaper} shape="tick" text="Thay tã" />
      </figcaption>
    </figure>
  );
}

function Legend({ color, shape, text }: { color: string; shape: 'bar' | 'dot' | 'tick'; text: string }) {
  const cls = shape === 'bar' ? 'h-2.5 w-4 rounded-full' : shape === 'dot' ? 'h-2.5 w-2.5 rounded-full' : 'h-2.5 w-[3px] rounded-full';
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cls} style={{ background: color }} aria-hidden />
      {text}
    </span>
  );
}
