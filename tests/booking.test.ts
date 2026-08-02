import { describe, expect, it } from 'vitest';
import { isConfiguredCourtSlot } from '@/lib/booking';

describe('isConfiguredCourtSlot', () => {
  it('acepta solamente slots generados por la configuracion de la cancha', () => {
    expect(isConfiguredCourtSlot('18:00', '23:00', 60, '18:00', '19:00')).toBe(true);
    expect(isConfiguredCourtSlot('18:00', '23:00', 90, '19:00', '20:30')).toBe(true);
  });

  it('rechaza horarios fuera de apertura o no alineados a la grilla', () => {
    expect(isConfiguredCourtSlot('18:00', '23:00', 60, '03:00', '04:00')).toBe(false);
    expect(isConfiguredCourtSlot('18:00', '23:00', 60, '18:30', '19:30')).toBe(false);
    expect(isConfiguredCourtSlot('18:00', '23:00', 90, '22:00', '23:30')).toBe(false);
  });
});
