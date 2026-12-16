/** Múi giờ nghiệp vụ: Việt Nam (UTC+7, không có giờ mùa hè). */
export const TZ = 'Asia/Ho_Chi_Minh';
const OFFSET = '+07:00';

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** YYYY-MM-DD theo giờ Việt Nam */
export const localDate = (d: Date = new Date()) => dateFmt.format(d);
/** HH:MM theo giờ Việt Nam */
export const localTime = (d: Date = new Date()) => timeFmt.format(d);
/** Số phút kể từ 00:00 theo giờ Việt Nam */
export function localMinutes(d: Date = new Date()) {
  const [h, m] = localTime(d).split(':').map(Number);
  return h * 60 + m;
}
/** Thời điểm ứng với ngày + giờ địa phương */
export const atLocal = (date: string, time = '00:00') => new Date(`${date}T${time}:00${OFFSET}`);
/** Bắt đầu ngày địa phương */
export const dayStart = (date: string) => atLocal(date, '00:00');

const utc = (date: string) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10));
export function addDays(date: string, n: number) {
  return new Date(utc(date) + n * 86400000).toISOString().slice(0, 10);
}
/** b − a tính theo ngày */
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86400000);

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
