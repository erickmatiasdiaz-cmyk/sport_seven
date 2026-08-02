import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword, setAuthCookie } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { isValidPassword, isValidPhone, normalizeEmail, normalizeText } from '@/lib/validation';

// POST /api/auth/register
export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimit(request, {
      keyPrefix: 'auth:register',
      maxRequests: 5,
      windowMs: 60 * 1000,
    });
    if (limited) return limited;

    if (process.env.ENABLE_PUBLIC_REGISTRATION !== 'true') {
      return NextResponse.json(
        { error: 'Registro publico deshabilitado' },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Cuerpo de la solicitud invalido' },
        { status: 400 }
      );
    }
    const { name, email, password, phone } = body;

    // Validate required fields
    if (!name || !email || !password) {
      return NextResponse.json(
        { error: 'Nombre, email y contraseña son requeridos' },
        { status: 400 }
      );
    }

    const normalizedName = normalizeText(name, 100, 2);
    if (!normalizedName) {
      return NextResponse.json(
        { error: 'El nombre debe tener entre 2 y 100 caracteres' },
        { status: 400 }
      );
    }

    // Se guarda en minusculas para que el login no dependa de la capitalizacion.
    const normalizedEmail = normalizeEmail(typeof email === 'string' ? email.trim() : email);
    if (!normalizedEmail) {
      return NextResponse.json(
        { error: 'El email no es válido' },
        { status: 400 }
      );
    }

    const accountLimited = await rateLimit(request, {
      keyPrefix: 'auth:register-account',
      identifier: normalizedEmail,
      maxRequests: 3,
      windowMs: 60 * 60 * 1000,
    });
    if (accountLimited) return accountLimited;

    if (!isValidPassword(password)) {
      return NextResponse.json(
        { error: 'La contraseña debe tener entre 8 y 72 caracteres' },
        { status: 400 }
      );
    }

    if (phone && !isValidPhone(phone)) {
      return NextResponse.json(
        { error: 'El teléfono no es válido' },
        { status: 400 }
      );
    }

    // Check if user already exists (case-insensitive por cuentas antiguas)
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: 'Este email ya está registrado' },
        { status: 409 }
      );
    }

    // Hash password
    const hashedPassword = await hashPassword(password);

    // Create user
    const user = await prisma.user.create({
      data: {
        name: normalizedName,
        email: normalizedEmail,
        phone: phone ? String(phone).trim() : undefined,
        password: hashedPassword,
        role: 'user',
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
      },
    });

    // Convert null to undefined for phone
    const userSession = {
      ...user,
      phone: user.phone ?? undefined,
    };

    const response = NextResponse.json({ user: userSession }, { status: 201 });
    setAuthCookie(response, user.id);

    return response;
  } catch (error) {
    console.error('[auth/register] POST', error);
    return NextResponse.json(
      { error: 'Error al registrar usuario' },
      { status: 500 }
    );
  }
}
