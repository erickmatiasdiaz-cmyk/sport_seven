import { describe, expect, it } from 'vitest';
import { minutesUntilSlot, timeToMinutes, type AppDateTime } from '@/lib/time';

describe('timeToMinutes', () => {
  it('convierte HH:MM a minutos desde medianoche', () => {
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('18:30')).toBe(1110);
    expect(timeToMinutes('23:59')).toBe(1439);
  });
});

describe('minutesUntilSlot', () => {
  const now: AppDateTime = { date: '2026-07-02', minutes: timeToMinutes('10:00') };

  it('mismo dia', () => {
    expect(minutesUntilSlot('2026-07-02', '18:00', now)).toBe(8 * 60);
    expect(minutesUntilSlot('2026-07-02', '10:00', now)).toBe(0);
    expect(minutesUntilSlot('2026-07-02', '09:00', now)).toBe(-60);
  });

  it('cruza dias y meses', () => {
    expect(minutesUntilSlot('2026-07-03', '10:00', now)).toBe(24 * 60);
    expect(minutesUntilSlot('2026-08-01', '10:00', now)).toBe(30 * 24 * 60);
    expect(minutesUntilSlot('2026-07-01', '10:00', now)).toBe(-24 * 60);
  });
});
