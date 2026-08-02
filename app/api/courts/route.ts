import { NextRequest, NextResponse } from 'next/server';
import { ensureBootstrapData } from '@/lib/bootstrap';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, requireAdmin } from '@/lib/auth';
import { isValidTimeString, normalizeText } from '@/lib/validation';
import { timeToMinutes } from '@/lib/time';

const DEFAULT_COURT_IMAGE =
  'https://images.unsplash.com/photo-1577223625816-7546f13df25d?w=400&h=250&fit=crop';
const MAX_INLINE_IMAGE_LENGTH = 350_000;

class CourtValidationError extends Error {}

interface CourtValues {
  name: string;
  description: string | null;
  image: string;
  price60: number;
  price90: number;
  openingTime: string;
  closingTime: string;
  allows60: boolean;
  allows90: boolean;
  isActive: boolean;
}

function validateImage(value: unknown) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new CourtValidationError('La imagen debe ser una URL HTTPS o una imagen valida');
  }

  if (/^data:image\/(jpeg|png|webp);base64,/i.test(value)) {
    if (value.length > MAX_INLINE_IMAGE_LENGTH) {
      throw new CourtValidationError('La imagen subida supera el limite de 350 KB');
    }
    return value;
  }

  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || value.length > 2048) throw new Error('invalid');
    return value;
  } catch {
    throw new CourtValidationError('La imagen debe usar una URL HTTPS valida');
  }
}

function validatePrice(value: unknown, label: string) {
  const price = Number(value);
  if (!Number.isInteger(price) || price <= 0 || price > 10_000_000) {
    throw new CourtValidationError(`${label} debe ser un entero positivo`);
  }
  return price;
}

function buildCourtValues(body: Record<string, unknown>, current?: CourtValues): CourtValues {
  const name = normalizeText(body.name ?? current?.name, 100, 2);
  if (!name) throw new CourtValidationError('El nombre debe tener entre 2 y 100 caracteres');

  const rawDescription = body.description ?? current?.description ?? null;
  const description = rawDescription === '' || rawDescription === null
    ? null
    : normalizeText(rawDescription, 120);
  if (rawDescription !== '' && rawDescription !== null && !description) {
    throw new CourtValidationError('La descripcion no puede superar 120 caracteres');
  }

  const openingTime = String(body.openingTime ?? current?.openingTime ?? '18:00');
  const closingTime = String(body.closingTime ?? current?.closingTime ?? '23:00');
  if (
    !isValidTimeString(openingTime) ||
    !isValidTimeString(closingTime) ||
    timeToMinutes(openingTime) >= timeToMinutes(closingTime)
  ) {
    throw new CourtValidationError('El horario de apertura y cierre no es valido');
  }

  const allows60 = body.allows60 ?? current?.allows60 ?? true;
  const allows90 = body.allows90 ?? current?.allows90 ?? false;
  const isActive = body.isActive ?? current?.isActive ?? true;
  if (
    typeof allows60 !== 'boolean' ||
    typeof allows90 !== 'boolean' ||
    typeof isActive !== 'boolean'
  ) {
    throw new CourtValidationError('Las opciones de la cancha deben ser booleanas');
  }
  if (!allows60 && !allows90) {
    throw new CourtValidationError('Debes permitir al menos una duracion (60 o 90 minutos)');
  }

  const availableMinutes = timeToMinutes(closingTime) - timeToMinutes(openingTime);
  if (availableMinutes < (allows90 ? 90 : 60)) {
    throw new CourtValidationError('El horario configurado es menor que la duracion permitida');
  }

  return {
    name,
    description,
    image: validateImage(body.image ?? current?.image ?? DEFAULT_COURT_IMAGE),
    price60: validatePrice(body.price60 ?? current?.price60 ?? 20_000, 'El precio de 60 minutos'),
    price90: validatePrice(body.price90 ?? current?.price90 ?? 30_000, 'El precio de 90 minutos'),
    openingTime,
    closingTime,
    allows60,
    allows90,
    isActive,
  };
}

export async function GET(request: NextRequest) {
  try {
    await ensureBootstrapData();
    const includeInactive = new URL(request.url).searchParams.get('includeInactive') === 'true';
    const user = await getCurrentUser(request);
    const where = !includeInactive || user?.role !== 'admin' ? { isActive: true } : {};

    const courts = await prisma.court.findMany({
      where,
      orderBy: { createdAt: 'asc' },
    });
    return NextResponse.json(courts);
  } catch (error) {
    console.error('[courts] GET', error);
    return NextResponse.json({ error: 'Error fetching courts' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { response } = await requireAdmin(request);
    if (response) return response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Cuerpo de la solicitud invalido' }, { status: 400 });
    }

    const values = buildCourtValues(body);
    const court = await prisma.court.create({ data: values });

    return NextResponse.json(court, { status: 201 });
  } catch (error) {
    if (error instanceof CourtValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('[courts] POST', error);
    return NextResponse.json({ error: 'Error al crear la cancha' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { response } = await requireAdmin(request);
    if (response) return response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Cuerpo de la solicitud invalido' }, { status: 400 });
    }

    const id = typeof body.id === 'string' ? body.id : null;
    if (!id) return NextResponse.json({ error: 'El ID es requerido' }, { status: 400 });

    const court = await prisma.court.findUnique({ where: { id } });
    if (!court) return NextResponse.json({ error: 'Cancha no encontrada' }, { status: 404 });

    const values = buildCourtValues(body, court);
    const updated = await prisma.court.update({ where: { id }, data: values });

    return NextResponse.json(updated);
  } catch (error) {
    if (error instanceof CourtValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('[courts] PUT', error);
    return NextResponse.json({ error: 'Error al actualizar la cancha' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { response } = await requireAdmin(request);
    if (response) return response;

    const id = new URL(request.url).searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'El ID es requerido' }, { status: 400 });

    const court = await prisma.court.findUnique({ where: { id } });
    if (!court) return NextResponse.json({ error: 'Cancha no encontrada' }, { status: 404 });

    const reservationCount = await prisma.reservation.count({ where: { courtId: id } });
    if (reservationCount > 0) {
      await prisma.court.update({ where: { id }, data: { isActive: false } });
      return NextResponse.json({ success: true, deactivated: true });
    }

    await prisma.court.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[courts] DELETE', error);
    return NextResponse.json({ error: 'Error al eliminar la cancha' }, { status: 500 });
  }
}
