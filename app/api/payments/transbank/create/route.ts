import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireUser } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { isPastSlot } from '@/lib/availability';
import {
  getPaymentHoldExpirationDate,
  getReservationPaymentAmount,
} from '@/lib/reservations';
import { createWebpayTransaction } from '@/lib/transbank';

function getAppUrl(request: NextRequest) {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (configuredUrl) return configuredUrl.replace(/\/$/, '');

  return new URL(request.url).origin;
}

function createAttemptId() {
  // Webpay acepta hasta 26 caracteres alfanumericos en buy_order.
  return `SS${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
}

function isUniqueConflict(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

async function returnPendingAttempt(reservationId: string) {
  const pending = await prisma.payment.findFirst({
    where: { reservationId, status: { in: ['pending', 'in_process'] } },
    orderBy: { createdAt: 'desc' },
  });

  if (pending?.status === 'in_process') {
    return NextResponse.json(
      { error: 'El pago se esta confirmando. No inicies un cobro nuevo.' },
      { status: 409 }
    );
  }

  if (pending?.token && pending.checkoutUrl) {
    return NextResponse.json({ url: pending.checkoutUrl, token: pending.token });
  }

  return NextResponse.json(
    { error: 'El pago se esta iniciando. Intenta nuevamente en unos segundos.' },
    { status: 409 }
  );
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await requireUser(request);
    if (response) return response;

    const limited = await rateLimit(request, {
      keyPrefix: 'payments:create',
      identifier: user.id,
      maxRequests: user.role === 'admin' ? 30 : 10,
      windowMs: 15 * 60 * 1000,
    });
    if (limited) return limited;

    const body = await request.json().catch(() => null);
    const reservationId = body && typeof body.reservationId === 'string'
      ? body.reservationId
      : null;

    if (!reservationId) {
      return NextResponse.json({ error: 'reservationId es requerido' }, { status: 400 });
    }

    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { court: true },
    });

    if (!reservation) {
      return NextResponse.json({ error: 'Reserva no encontrada' }, { status: 404 });
    }

    if (reservation.userId !== user.id && user.role !== 'admin') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const approvedPayment = await prisma.payment.findFirst({
      where: { reservationId, status: 'approved' },
      select: { id: true },
    });
    if (approvedPayment || reservation.status === 'confirmed') {
      return NextResponse.json({ error: 'Esta reserva ya esta pagada' }, { status: 409 });
    }

    if (reservation.status !== 'pending_payment') {
      return NextResponse.json(
        { error: 'Esta reserva no esta pendiente de pago' },
        { status: 400 }
      );
    }

    if (
      reservation.createdAt < getPaymentHoldExpirationDate() ||
      isPastSlot(reservation.date, reservation.startTime)
    ) {
      await prisma.reservation.updateMany({
        where: { id: reservation.id, status: 'pending_payment' },
        data: { status: 'expired' },
      });
      return NextResponse.json(
        { error: 'El tiempo para pagar esta reserva expiro. Selecciona nuevamente el horario.' },
        { status: 410 }
      );
    }

    // Intentos antiguos de MercadoPago no tienen un token Webpay reutilizable.
    await prisma.payment.updateMany({
      where: { reservationId, status: 'pending', provider: { not: 'transbank' } },
      data: { status: 'cancelled', rawStatus: 'LEGACY_SUPERSEDED' },
    });

    const pendingAttempt = await prisma.payment.findFirst({
      where: {
        reservationId,
        status: { in: ['pending', 'in_process'] },
        provider: 'transbank',
      },
      orderBy: { createdAt: 'desc' },
    });
    if (pendingAttempt) {
      return returnPendingAttempt(reservationId);
    }

    const amount =
      reservation.amount && reservation.amount > 0
        ? reservation.amount
        : getReservationPaymentAmount(
            reservation.court.price60,
            reservation.court.price90,
            reservation.durationMinutes
          );

    if (!Number.isInteger(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Monto de pago invalido' }, { status: 400 });
    }

    const attemptId = createAttemptId();
    let payment;
    try {
      payment = await prisma.payment.create({
        data: {
          reservationId: reservation.id,
          externalReference: attemptId,
          provider: 'transbank',
          amount,
          buyOrder: attemptId,
          status: 'pending',
        },
      });
    } catch (error) {
      // El indice parcial permite un solo intento activo por reserva. Si dos
      // solicitudes compiten, ambas reciben el mismo token en vez de emitir dos.
      if (isUniqueConflict(error)) return returnPendingAttempt(reservationId);
      throw error;
    }

    try {
      const transaction = await createWebpayTransaction({
        buyOrder: attemptId,
        sessionId: reservation.id,
        amount,
        returnUrl: `${getAppUrl(request)}/api/payments/transbank/commit`,
      });

      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          token: transaction.token,
          checkoutUrl: transaction.url,
        },
      });

      return NextResponse.json({ url: transaction.url, token: transaction.token });
    } catch (error) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'rejected', rawStatus: 'CREATE_FAILED' },
      }).catch(() => {});
      throw error;
    }
  } catch (error) {
    console.error('[payments/create]', error);
    return NextResponse.json({ error: 'Error al crear pago' }, { status: 500 });
  }
}
