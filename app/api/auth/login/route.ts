import { NextRequest, NextResponse } from 'next/server';
import { ensureBootstrapData } from '@/lib/bootstrap';
import { prisma } from '@/lib/prisma';
import { comparePassword, hashPassword, setAuthCookie } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';

// Hash de una clave aleatoria: se compara contra el cuando el email no existe
// para que la respuesta demore lo mismo y no se pueda enumerar usuarios.
let dummyHashPromise: Promise<string> | null = null;
function getDummyHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword(crypto.randomUUID());
  }
  return dummyHashPromise;
}

// POST /api/auth/login
export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimit(request, {
      keyPrefix: 'auth:login',
      maxRequests: 10,
      windowMs: 60 * 1000,
    });
    if (limited) return limited;

    await ensureBootstrapData();

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Cuerpo de la solicitud invalido' },
        { status: 400 }
      );
    }
    const { email, password } = body;

    // Validate required fields
    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email y contraseña son requeridos' },
        { status: 400 }
      );
    }

    const accountLimited = await rateLimit(request, {
      keyPrefix: 'auth:login-account',
      identifier: String(email),
      maxRequests: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (accountLimited) return accountLimited;

    // Busqueda case-insensitive: las cuentas antiguas pueden tener el email
    // con mayusculas (los nuevos registros se guardan en minusculas).
    const user = await prisma.user.findFirst({
      where: { email: { equals: String(email).trim(), mode: 'insensitive' } },
    });

    if (!user) {
      await comparePassword(String(password), await getDummyHash());
      return NextResponse.json(
        { error: 'Email o contraseña incorrectos' },
        { status: 401 }
      );
    }

    // Verify password
    const isValidPassword = await comparePassword(String(password), user.password);

    if (!isValidPassword) {
      return NextResponse.json(
        { error: 'Email o contraseña incorrectos' },
        { status: 401 }
      );
    }

    const userSession = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone || undefined,
      role: user.role,
    };

    const response = NextResponse.json({ user: userSession });
    setAuthCookie(response, user.id, user.sessionVersion);

    return response;
  } catch (error) {
    console.error('[auth/login] POST', error);
    return NextResponse.json(
      { error: 'Error al iniciar sesion' },
      { status: 500 }
    );
  }
}
