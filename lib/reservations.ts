import { prisma } from '@/lib/prisma';
import { minutesUntilSlot, type AppDateTime } from '@/lib/time';

// El hold debe cubrir el flujo completo de Webpay (tarjeta + 2FA del banco),
// que facilmente supera los 5 minutos. Si expira mientras el usuario paga y
// otro toma el horario, el cobro queda en needs_refund.
const DEFAULT_PAYMENT_HOLD_MINUTES = 15;
const DEFAULT_CANCELLATION_WINDOW_HOURS = 24;

export function getPaymentHoldMinutes() {
  const configured = Number(process.env.PAYMENT_HOLD_MINUTES || DEFAULT_PAYMENT_HOLD_MINUTES);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_PAYMENT_HOLD_MINUTES;
}

export function getPaymentHoldExpirationDate() {
  return new Date(Date.now() - getPaymentHoldMinutes() * 60 * 1000);
}

// Monto a cobrar por una reserva. En modo "deposit" cobra un monto fijo; en
// modo "full" cobra el precio de la cancha segun la duracion.
export function getReservationPaymentAmount(
  price60?: number | null,
  price90?: number | null,
  durationMinutes = 60
) {
  if (process.env.PAYMENT_MODE === 'deposit') {
    const configured = Number(process.env.RESERVATION_DEPOSIT_AMOUNT || 5000);
    return Number.isInteger(configured) && configured > 0 ? configured : 5000;
  }

  return durationMinutes === 90 ? Number(price90 || 0) : Number(price60 || 0);
}

// Horas de anticipacion minima con que un usuario puede cancelar una reserva
// ya pagada. 0 deshabilita la restriccion.
export function getCancellationWindowHours() {
  const configured = Number(process.env.CANCELLATION_WINDOW_HOURS ?? DEFAULT_CANCELLATION_WINDOW_HOURS);
  return Number.isFinite(configured) && configured >= 0
    ? configured
    : DEFAULT_CANCELLATION_WINDOW_HOURS;
}

// Aplica solo a reservas confirmadas (pagadas) de usuarios normales; las
// pendientes de pago se pueden cancelar siempre y el admin no tiene limite.
export function isWithinCancellationWindow(date: string, startTime: string, now?: AppDateTime) {
  const windowHours = getCancellationWindowHours();
  if (windowHours === 0) return true;

  return minutesUntilSlot(date, startTime, now) >= windowHours * 60;
}

export async function expireStalePendingPayments() {
  return prisma.reservation.updateMany({
    where: {
      status: 'pending_payment',
      createdAt: {
        lt: getPaymentHoldExpirationDate(),
      },
    },
    data: {
      status: 'expired',
    },
  });
}

// Versión acotada a una cancha+fecha: barata (usa el índice courtId+date) y
// segura de llamar en el camino de creación de reservas, en lugar del UPDATE
// global que satura la base bajo concurrencia.
export async function expireStalePendingPaymentsForSlot(courtId: string, date: string) {
  return prisma.reservation.updateMany({
    where: {
      courtId,
      date,
      status: 'pending_payment',
      createdAt: {
        lt: getPaymentHoldExpirationDate(),
      },
    },
    data: {
      status: 'expired',
    },
  });
}
