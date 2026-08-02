import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isPastSlot } from '@/lib/availability';
import { requireUser } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import {
  getCancellationWindowHours,
  getPaymentHoldExpirationDate,
  getReservationPaymentAmount,
  isWithinCancellationWindow,
} from '@/lib/reservations';
import { isValidDateString, isValidPhone, isValidTimeString, normalizeText } from '@/lib/validation';
import {
  ACTIVE_RESERVATION_STATUSES,
  isConfiguredCourtSlot,
  lockCourtDate,
  SlotUnavailableError,
} from '@/lib/booking';

function isValidStatus(status: unknown) {
  return (
    status === 'pending' ||
    status === 'pending_payment' ||
    status === 'confirmed' ||
    status === 'cancelled' ||
    status === 'expired' ||
    status === 'payment_failed'
  );
}

function minutesBetween(startTime: string, endTime: string) {
  const [startHour, startMinute] = startTime.split(':').map(Number);
  const [endHour, endMinute] = endTime.split(':').map(Number);

  if (
    Number.isNaN(startHour) ||
    Number.isNaN(startMinute) ||
    Number.isNaN(endHour) ||
    Number.isNaN(endMinute)
  ) {
    return null;
  }

  return endHour * 60 + endMinute - (startHour * 60 + startMinute);
}

function isReservationConflict(error: any) {
  const message = String(error?.message ?? '');
  return (
    error?.code === 'P2002' ||
    error?.code === 'P2034' ||
    message.includes('reservations_no_overlap')
  );
}

export async function GET(request: NextRequest) {
  try {
    const { user, response } = await requireUser(request);
    if (response) return response;

    const { searchParams } = new URL(request.url);
    const phone = searchParams.get('phone');
    const date = searchParams.get('date');
    const courtId = searchParams.get('courtId');

    const where: any = {};

    if (phone) where.customerPhone = phone;

    if (date) where.date = date;
    if (courtId) where.courtId = courtId;
    if (user?.role !== 'admin') where.userId = user?.id;

    const reservations = await prisma.reservation.findMany({
      where,
      include: {
        court: true,
        payments: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            amount: true,
            currency: true,
            status: true,
            paidAt: true,
            refundAmount: true,
            refundType: true,
            refundedAt: true,
            createdAt: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
          },
        },
      },
      orderBy: [
        { date: 'asc' },
        { startTime: 'asc' },
      ],
    });

    return NextResponse.json(reservations);
  } catch (error) {
    console.error('[reservations] GET', error);
    return NextResponse.json(
      { error: 'Error fetching reservations' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { user, response } = await requireUser(request);
    if (response) return response;

    const limited = await rateLimit(request, {
      keyPrefix: 'reservations:create',
      identifier: user.id,
      maxRequests: user.role === 'admin' ? 60 : 12,
      windowMs: 60 * 60 * 1000,
    });
    if (limited) return limited;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Cuerpo de la solicitud invalido' },
        { status: 400 }
      );
    }
    const { courtId, customerName, customerPhone, date, startTime, endTime, status, durationMinutes } = body;

    if (!courtId || !customerName || !customerPhone || !date || !startTime || !endTime) {
      return NextResponse.json(
        { error: 'Todos los campos son requeridos' },
        { status: 400 }
      );
    }

    const normalizedName = normalizeText(customerName, 100, 2);
    if (!normalizedName) {
      return NextResponse.json(
        { error: 'El nombre debe tener entre 2 y 100 caracteres' },
        { status: 400 }
      );
    }

    if (!isValidPhone(customerPhone)) {
      return NextResponse.json(
        { error: 'El teléfono no es válido' },
        { status: 400 }
      );
    }

    if (!isValidDateString(date) || !isValidTimeString(startTime) || !isValidTimeString(endTime)) {
      return NextResponse.json(
        { error: 'Fecha u horario con formato invalido' },
        { status: 400 }
      );
    }

    const duration = durationMinutes || minutesBetween(startTime, endTime);
    if (duration !== 60 && duration !== 90) {
      return NextResponse.json(
        { error: 'La duracion debe ser de 60 o 90 minutos' },
        { status: 400 }
      );
    }

    if (minutesBetween(startTime, endTime) !== duration) {
      return NextResponse.json(
        { error: 'El horario no coincide con la duracion seleccionada' },
        { status: 400 }
      );
    }

    const court = await prisma.court.findUnique({
      where: { id: courtId },
    });

    if (!court || !court.isActive) {
      return NextResponse.json(
        { error: 'Cancha no disponible' },
        { status: 404 }
      );
    }

    if ((duration === 60 && !court.allows60) || (duration === 90 && !court.allows90)) {
      return NextResponse.json(
        { error: 'Esta duracion no esta permitida para la cancha seleccionada' },
        { status: 400 }
      );
    }

    // Solo un admin puede fijar el estado al crear (p. ej. reservas manuales).
    // Un usuario normal siempre crea la reserva pendiente de pago para no
    // poder saltarse Webpay.
    const reservationStatus =
      user.role === 'admin' && isValidStatus(status) ? status : 'pending_payment';
    if (
      isPastSlot(date, startTime) ||
      !isConfiguredCourtSlot(
        court.openingTime,
        court.closingTime,
        duration,
        startTime,
        endTime
      )
    ) {
      return NextResponse.json(
        { error: 'El horario no pertenece a los horarios configurados para esta cancha' },
        { status: 400 }
      );
    }

    const reservation = await prisma.$transaction(async (tx) => {
      await lockCourtDate(tx, courtId, date);

      await tx.reservation.updateMany({
        where: {
          courtId,
          date,
          status: 'pending_payment',
          createdAt: { lt: getPaymentHoldExpirationDate() },
        },
        data: { status: 'expired' },
      });

      const [overlappingReservation, overlappingBlock] = await Promise.all([
        tx.reservation.findFirst({
          where: {
            courtId,
            date,
            status: { in: [...ACTIVE_RESERVATION_STATUSES] },
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
          select: { id: true },
        }),
        tx.blockedSlot.findFirst({
          where: {
            courtId,
            date,
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
          select: { id: true },
        }),
      ]);

      if (overlappingReservation || overlappingBlock) throw new SlotUnavailableError();

      return tx.reservation.create({
        data: {
          userId: user.id,
          courtId,
          customerName: normalizedName,
          customerPhone: String(customerPhone).trim(),
          date,
          startTime,
          endTime,
          durationMinutes: duration,
          amount: getReservationPaymentAmount(court.price60, court.price90, duration),
          status: reservationStatus,
        },
        include: { court: true },
      });
    });

    return NextResponse.json(reservation, { status: 201 });
  } catch (error: any) {
    if (error instanceof SlotUnavailableError || isReservationConflict(error)) {
      return NextResponse.json(
        { error: 'Este horario no esta disponible' },
        { status: 409 }
      );
    }

    console.error('[reservations] POST', error);
    return NextResponse.json(
      { error: 'Error al crear la reserva' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { user, response } = await requireUser(request);
    if (response) return response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Cuerpo de la solicitud invalido' },
        { status: 400 }
      );
    }
    const { id, status } = body;

    if (!id || !isValidStatus(status)) {
      return NextResponse.json(
        { error: 'id y un estado valido son requeridos' },
        { status: 400 }
      );
    }

    const reservation = await prisma.reservation.findUnique({
      where: { id },
    });

    if (!reservation) {
      return NextResponse.json(
        { error: 'Reserva no encontrada' },
        { status: 404 }
      );
    }

    if (user?.role !== 'admin' && reservation.userId !== user?.id) {
      return NextResponse.json(
        { error: 'No autorizado' },
        { status: 403 }
      );
    }

    // Un usuario normal solo puede cancelar su reserva. Confirmar o cambiar a
    // otros estados queda reservado a admin para no saltarse el pago.
    if (user?.role !== 'admin' && status !== 'cancelled') {
      return NextResponse.json(
        { error: 'Solo puedes cancelar tus reservas' },
        { status: 403 }
      );
    }

    // Una reserva ya pagada solo se puede cancelar con la anticipacion minima
    // configurada (el pago se devuelve manualmente); el admin no tiene limite.
    if (
      user?.role !== 'admin' &&
      reservation.status === 'confirmed' &&
      !isWithinCancellationWindow(reservation.date, reservation.startTime)
    ) {
      return NextResponse.json(
        {
          error: `Las reservas pagadas solo se pueden cancelar con al menos ${getCancellationWindowHours()} horas de anticipación. Contacta al administrador.`,
        },
        { status: 403 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.reservation.update({
        where: { id },
        data: { status },
        include: { court: true },
      });

      // Se revisan los pagos siempre que se cancela. Esto tambien cubre la
      // carrera en que Webpay confirma entre la lectura anterior y este UPDATE.
      if (status === 'cancelled') {
        await tx.payment.updateMany({
          where: { reservationId: id, status: 'approved' },
          data: { status: 'needs_refund' },
        });
      }

      return result;
    });

    return NextResponse.json(updated);
  } catch (error) {
    console.error('[reservations] PATCH', error);
    return NextResponse.json(
      { error: 'Error al actualizar la reserva' },
      { status: 500 }
    );
  }
}
