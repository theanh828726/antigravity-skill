import { describe, expect, it } from 'vitest';
import { predictNextFeed } from '../src/feeding';

const at = (iso: string) => ({ started_at: iso });

describe('predictNextFeed', () => {
  const now = new Date('2026-12-16T12:00:00Z');
  it('4 cữ cách đều 3 giờ → khoảng đúng 3 giờ sau cữ cuối', () => {
    const r = predictNextFeed(
      [at('2026-12-16T00:00:00Z'), at('2026-12-16T03:00:00Z'), at('2026-12-16T06:00:00Z'), at('2026-12-16T09:00:00Z')],
      now,
    );
    expect(r?.from.toISOString()).toBe('2026-12-16T12:00:00.000Z');
    expect(r?.to.toISOString()).toBe('2026-12-16T12:00:00.000Z');
  });
  it('khoảng cách khác nhau → từ p25 đến p75', () => {
    // khoảng cách: 2h, 3h, 4h, 3h → sắp xếp 2,3,3,4 → p25=2.75h, p75=3.25h
    const r = predictNextFeed(
      [at('2026-12-15T22:00:00Z'), at('2026-12-16T00:00:00Z'), at('2026-12-16T03:00:00Z'), at('2026-12-16T07:00:00Z'), at('2026-12-16T10:00:00Z')],
      now,
    )!;
    expect(r.from.toISOString()).toBe('2026-12-16T12:45:00.000Z');
    expect(r.to.toISOString()).toBe('2026-12-16T13:15:00.000Z');
  });
  it('ít hơn 4 cữ → null', () => {
    expect(predictNextFeed([at('2026-12-16T06:00:00Z'), at('2026-12-16T09:00:00Z')], now)).toBeNull();
  });
  it('bỏ qua cữ cũ hơn 48 giờ, cữ trong tương lai và thứ tự lộn xộn', () => {
    const r = predictNextFeed(
      [at('2026-12-16T09:00:00Z'), at('2026-12-13T00:00:00Z'), at('2026-12-16T03:00:00Z'), at('2026-12-16T06:00:00Z'), at('2026-12-16T00:00:00Z'), at('2026-12-16T15:00:00Z')],
      now,
    );
    expect(r?.from.toISOString()).toBe('2026-12-16T12:00:00.000Z');
  });
});
