import { describe, expect, it } from 'vitest';
import { generateTimeSlotsForCourt } from '@/lib/availability';

describe('generateTimeSlotsForCourt', () => {
  it('genera slots de 60 minutos cada 1 hora dentro del horario', () => {
    const slots = generateTimeSlotsForCourt('18:00', '23:00', 60);

    expect(slots).toEqual([
      { startTime: '18:00', endTime: '19:00' },
      { startTime: '19:00', endTime: '20:00' },
      { startTime: '20:00', endTime: '21:00' },
      { startTime: '21:00', endTime: '22:00' },
      { startTime: '22:00', endTime: '23:00' },
    ]);
  });

  it('los slots de 90 minutos nunca terminan despues del cierre', () => {
    const slots = generateTimeSlotsForCourt('18:00', '23:00', 90);

    expect(slots[0]).toEqual({ startTime: '18:00', endTime: '19:30' });
    expect(slots[slots.length - 1].endTime <= '23:00').toBe(true);
    for (const slot of slots) {
      expect(slot.endTime <= '23:00').toBe(true);
    }
  });

  it('no genera slots si el horario es mas corto que la duracion', () => {
    expect(generateTimeSlotsForCourt('22:00', '22:30', 60)).toEqual([]);
  });

  it('maneja medias horas en apertura y cierre', () => {
    const slots = generateTimeSlotsForCourt('18:30', '21:30', 60);

    expect(slots).toEqual([
      { startTime: '18:30', endTime: '19:30' },
      { startTime: '19:30', endTime: '20:30' },
      { startTime: '20:30', endTime: '21:30' },
    ]);
  });
});
