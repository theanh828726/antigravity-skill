import { daysBetween } from './time';

/** Số tháng tròn theo lịch giữa hai ngày YYYY-MM-DD */
export function ageInMonths(birth: string, today: string) {
  const [y1, m1, d1] = birth.split('-').map(Number);
  const [y2, m2, d2] = today.split('-').map(Number);
  let m = (y2 - y1) * 12 + (m2 - m1);
  if (d2 < d1) m--;
  return Math.max(0, m);
}

/** Nhãn tuổi thân thiện: "6 ngày", "11 tuần", "5 tháng", "2 tuổi 3 tháng" */
export function ageLabel(birth: string, today: string) {
  const days = daysBetween(birth, today);
  if (days < 0) return 'Chưa chào đời';
  if (days === 0) return 'Mới sinh';
  if (days < 14) return `${days} ngày`;
  if (days < 91) return `${Math.floor(days / 7)} tuần`;
  const months = ageInMonths(birth, today);
  if (months < 24) return `${months} tháng`;
  const y = Math.floor(months / 12);
  const rest = months % 12;
  return rest ? `${y} tuổi ${rest} tháng` : `${y} tuổi`;
}

/** Nhóm mốc tuổi dùng trong lịch tiêm */
export function ageGroup(birth: string, date: string) {
  if (daysBetween(birth, date) < 28) return 'Sơ sinh';
  const months = ageInMonths(birth, date);
  if (months < 24) return `${months} tháng`;
  return `${Math.floor(months / 12)} tuổi`;
}
