import { Prisma } from '@prisma/client';
import { generateTimeSlotsForCourt } from '@/lib/availability';

export const ACTIVE_RESERVATION_STATUSES = ['pending', 'pending_payment', 'confirmed'] as const;

export class SlotUnavailableError extends Error {
  constructor(message = 'Este horario no esta disponible') {
    super(message);
    this.name = 'SlotUnavailableError';
  }
}

// Las restricciones de exclusion solo coordinan filas dentro de una misma
// tabla. Este lock transaccional serializa reservas y bloqueos para la misma
// cancha+fecha, evitando carreras entre ambas tablas.
export async function lockCourtDate(
  tx: Prisma.TransactionClient,
  courtId: string,
  date: string
) {
  const key = `${courtId}:${date}`;
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}

export function isConfiguredCourtSlot(
  openingTime: string,
  closingTime: string,
  durationMinutes: 60 | 90,
  startTime: string,
  endTime: string
) {
  return generateTimeSlotsForCourt(openingTime, closingTime, durationMinutes).some(
    (slot) => slot.startTime === startTime && slot.endTime === endTime
  );
}
