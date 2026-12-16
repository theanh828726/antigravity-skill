import { localDate, localTime, addDays } from '@mam/shared';

export const uid = () => crypto.randomUUID();

/** "Hôm nay", "Hôm qua", "Ngày mai" hoặc "T5, 18/12" */
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export function weekday(date: string) {
  return WEEKDAY[new Date(`${date}T12:00:00+07:00`).getUTCDay()];
}
export function dayLabel(date: string, today = localDate()) {
  if (date === today) return 'Hôm nay';
  if (date === addDays(today, -1)) return 'Hôm qua';
  if (date === addDays(today, 1)) return 'Ngày mai';
  return `${weekday(date)}, ${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
export const ddmm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
export const ddmmyyyy = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
export const hhmm = (iso: string) => localTime(new Date(iso));

/** 135 phút → "2 giờ 15 phút"; 45 → "45 phút" */
export function duration(min: number) {
  min = Math.round(min);
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} giờ ${m} phút` : `${h} giờ`;
}
/** 135 → "2g15" (gọn cho ô số liệu) */
export function durationShort(min: number) {
  min = Math.round(min);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m}p`;
  return `${h}g${String(m).padStart(2, '0')}`;
}
/** Đồng hồ đếm: "12:05" hoặc "1:02:05" */
export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}
export const kg = (g: number) => `${(g / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg`;
export const cm = (mm: number) => `${(mm / 10).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} cm`;

/** Giá trị cho <input type="datetime-local"> theo giờ VN */
export function toLocalInput(iso: string | Date) {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${localDate(d)}T${localTime(d)}`;
}
export function fromLocalInput(v: string) {
  return new Date(`${v}:00+07:00`).toISOString();
}
export const nowIso = () => new Date().toISOString();
