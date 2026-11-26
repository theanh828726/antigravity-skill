/** Business time zone: budget months and report date ranges follow local (Vietnam) calendar days, not UTC. */
const raw = process.env.APP_TIMEZONE ?? 'Asia/Ho_Chi_Minh';
export const TZ = /^[A-Za-z0-9_/+-]+$/.test(raw) ? raw : 'Asia/Ho_Chi_Minh';

/** SQL: first day of the local month of a timestamptz column, as a date */
export const localMonthSql = (col: string) => `date_trunc('month', ${col} AT TIME ZONE '${TZ}')::date`;
/** SQL: instant at which local date `d` (a ::date expression) starts */
export const localDayStartSql = (d: string) => `((${d})::timestamp AT TIME ZONE '${TZ}')`;

const fmt = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
/** YYYY-MM-DD of an instant in the business time zone */
export const localDate = (d: Date = new Date()) => fmt(d);
/** { year, month(1-12) } of an instant in the business time zone */
export function localYearMonth(d: Date = new Date()) {
  const [y, m] = fmt(d).split('-').map(Number);
  return { year: y, month: m };
}
/** First day (YYYY-MM-DD) of the local month `back` months before the current one */
export function localMonthStart(back = 0, d: Date = new Date()) {
  const { year, month } = localYearMonth(d);
  const t = new Date(Date.UTC(year, month - 1 - back, 1));
  return t.toISOString().slice(0, 10);
}
