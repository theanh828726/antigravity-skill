import { describe, expect, it } from 'vitest';
import { shiftOf, SHIFT_ORDER, SHIFT_LABEL } from '../src/shifts';

describe('shiftOf', () => {
  it.each([
    ['00:00', 'night'], ['05:59', 'night'], ['06:00', 'morning'], ['11:59', 'morning'],
    ['12:00', 'afternoon'], ['17:59', 'afternoon'], ['18:00', 'evening'], ['21:59', 'evening'], ['22:00', 'night'], ['23:30', 'night'],
  ])('%s → %s', (t, s) => expect(shiftOf(t)).toBe(s));
  it('thứ tự và nhãn tiếng Việt', () => {
    expect(SHIFT_ORDER).toEqual(['morning', 'afternoon', 'evening', 'night']);
    expect(SHIFT_LABEL.morning).toBe('Sáng');
    expect(SHIFT_LABEL.night).toBe('Đêm');
  });
});
