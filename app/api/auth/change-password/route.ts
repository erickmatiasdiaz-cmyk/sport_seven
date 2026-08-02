import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { comparePassword, hashPassword, requireUser, setAuthCookie } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { isValidPassword } from '@/lib/validation';

// POST /api/auth/change-password
// Cambia la contraseña del usuario autenticado e invalida todas sus sesiones
// anteriores (incrementa sessionVersion); esta sesion recibe un token nuevo.
export async function POST(request: NextRequest) {
  try {
    const limited = await rateLimit(request, {
      keyPrefix: 'auth:change-password',
      maxRequests: 5,
      windowMs: 60 * 1000,
    });
    if (limited) return limited;

    const { user, response } = await requireUser(request);
    if (response) return response;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: 'Cuerpo de la solicitud invalido' },
        { status: 400 }
      );
    }
    const { currentPassword, newPassword } = body;

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'La contraseña actual y la nueva son requeridas' },
        { status: 400 }
      );
    }

    if (!isValidPassword(newPassword)) {
      return NextResponse.json(
        { error: 'La nueva contraseña debe tener entre 8 y 72 caracteres' },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({ where: { id: user.id } });
    if (!dbUser) {
      return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
    }

    const isValid = await comparePassword(String(currentPassword), dbUser.password);
    if (!isValid) {
      return NextResponse.json(
        { error: 'La contraseña actual es incorrecta' },
        { status: 401 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        password: await hashPassword(newPassword),
        sessionVersion: { increment: 1 },
      },
      select: { id: true, sessionVersion: true },
    });

    const result = NextResponse.json({ success: true });
    setAuthCookie(result, updated.id, updated.sessionVersion);

    return result;
  } catch (error) {
    console.error('[auth/change-password] POST', error);
    return NextResponse.json(
      { error: 'Error al cambiar la contraseña' },
      { status: 500 }
    );
  }
}
