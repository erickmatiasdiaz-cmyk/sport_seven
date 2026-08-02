import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { isValidDateString, isValidTimeString, normalizeText } from '@/lib/validation';
import { timeToMinutes } from '@/lib/time';
import { ACTIVE_RESERVATION_STATUSES, lockCourtDate, SlotUnavailableError } from '@/lib/booking';
import { getPaymentHoldExpirationDate } from '@/lib/reservations';

export async function GET(request: NextRequest) {
  try {
    const { response } = await requireAdmin(request);
    if (response) return response;

    const { searchParams } = new URL(request.url);
    const courtId = searchParams.get('courtId');
    const date = searchParams.get('date');

    const where: any = {};
    if (courtId) where.courtId = courtId;
    if (date) where.date = date;

    const blockedSlots = await prisma.blockedSlot.findMany({
      where,
      include: {
        court: true,
      },
      orderBy: [
        { date: 'asc' },
        { startTime: 'asc' },
      ],
    });

    return NextResponse.json(blockedSlots);
  } catch (error) {
    console.error('[blocked-slots] GET', error);
    return NextResponse.json(
      { error: 'Error fetching blocked slots' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { response } = await requireAdmin(request);
    if (response) return response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Cuerpo de la solicitud invalido' },
        { status: 400 }
      );
    }

    const { courtId, date, startTime, endTime, reason } = body;

    if (!courtId || !date || !startTime || !endTime) {
      return NextResponse.json(
        { error: 'courtId, date, startTime, and endTime are required' },
        { status: 400 }
      );
    }

    if (!isValidDateString(date) || !isValidTimeString(startTime) || !isValidTimeString(endTime)) {
      return NextResponse.json(
        { error: 'Fecha u horario con formato invalido' },
        { status: 400 }
      );
    }

    const court = await prisma.court.findUnique({ where: { id: courtId } });
    if (!court) {
      return NextResponse.json({ error: 'Cancha no encontrada' }, { status: 404 });
    }

    if (
      timeToMinutes(startTime) >= timeToMinutes(endTime) ||
      startTime < court.openingTime ||
      endTime > court.closingTime
    ) {
      return NextResponse.json(
        { error: 'El bloqueo debe estar dentro del horario de apertura de la cancha' },
        { status: 400 }
      );
    }

    const blockedSlot = await prisma.$transaction(async (tx) => {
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

      const reservation = await tx.reservation.findFirst({
        where: {
          courtId,
          date,
          status: { in: [...ACTIVE_RESERVATION_STATUSES] },
          startTime: { lt: endTime },
          endTime: { gt: startTime },
        },
        select: { id: true },
      });
      if (reservation) {
        throw new SlotUnavailableError('Ya existe una reserva en ese horario');
      }

      return tx.blockedSlot.create({
        data: {
          courtId,
          date,
          startTime,
          endTime,
          reason: (reason && normalizeText(reason, 200)) || 'Mantenimiento',
        },
        include: { court: true },
      });
    });

    return NextResponse.json(blockedSlot, { status: 201 });
  } catch (error: any) {
    if (error instanceof SlotUnavailableError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    const message = String(error?.message ?? '');
    if (message.includes('blocked_slots_no_overlap')) {
      return NextResponse.json(
        { error: 'Ya existe un bloqueo que se solapa con ese horario' },
        { status: 409 }
      );
    }
    if (message.includes('blocked_slots_time_order_check')) {
      return NextResponse.json(
        { error: 'La hora de inicio debe ser anterior a la de termino' },
        { status: 400 }
      );
    }
    console.error('[blocked-slots] POST', error);
    return NextResponse.json(
      { error: 'Error creating blocked slot' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { response } = await requireAdmin(request);
    if (response) return response;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { error: 'id is required' },
        { status: 400 }
      );
    }

    await prisma.blockedSlot.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[blocked-slots] DELETE', error);
    return NextResponse.json(
      { error: 'Error deleting blocked slot' },
      { status: 500 }
    );
  }
}
