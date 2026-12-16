export type Shift = 'morning' | 'afternoon' | 'evening' | 'night';
export const SHIFT_ORDER: Shift[] = ['morning', 'afternoon', 'evening', 'night'];
export const SHIFT_LABEL: Record<Shift, string> = { morning: 'Sáng', afternoon: 'Chiều', evening: 'Tối', night: 'Đêm' };
export const SHIFT_HOURS: Record<Shift, string> = { morning: '06–12h', afternoon: '12–18h', evening: '18–22h', night: '22–06h' };

/** Ca theo giờ HH:MM: Sáng 06–12, Chiều 12–18, Tối 18–22, Đêm 22–06 */
export function shiftOf(time: string): Shift {
  const h = Number(time.slice(0, 2));
  if (h >= 6 && h < 12) return 'morning';
  if (h >= 12 && h < 18) return 'afternoon';
  if (h >= 18 && h < 22) return 'evening';
  return 'night';
}
