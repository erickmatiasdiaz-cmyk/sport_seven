import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { isValidPassword } from '@/lib/validation';

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, {
    keyPrefix: 'auth:reset-password',
    maxRequests: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const token = typeof body?.token === 'string' ? body.token : null;
  const newPassword = body?.newPassword;
  if (!token || token.length < 32 || token.length > 128) {
    return NextResponse.json({ error: 'El enlace no es valido o ya vencio' }, { status: 400 });
  }
  if (!isValidPassword(newPassword)) {
    return NextResponse.json(
      { error: 'La nueva contrasena debe tener entre 8 y 72 caracteres' },
      { status: 400 }
    );
  }

  const reset = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  if (!reset || reset.usedAt || reset.expiresAt <= new Date()) {
    return NextResponse.json({ error: 'El enlace no es valido o ya vencio' }, { status: 400 });
  }

  const password = await hashPassword(newPassword);
  try {
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: reset.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new Error('RESET_TOKEN_ALREADY_USED');

      await tx.user.update({
        where: { id: reset.userId },
        data: { password, sessionVersion: { increment: 1 } },
      });
      await tx.passwordResetToken.updateMany({
        where: { userId: reset.userId, usedAt: null },
        data: { usedAt: new Date() },
      });
    });
  } catch (error) {
    if (String((error as { message?: string })?.message).includes('RESET_TOKEN_ALREADY_USED')) {
      return NextResponse.json({ error: 'El enlace ya fue utilizado' }, { status: 409 });
    }
    console.error('[auth/reset-password]', error);
    return NextResponse.json({ error: 'No pudimos actualizar la contrasena' }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
