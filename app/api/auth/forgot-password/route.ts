import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { rateLimit } from '@/lib/rate-limit';
import { normalizeEmail } from '@/lib/validation';
import { getEmailConfigurationIssues, sendPasswordResetEmail } from '@/lib/email';
import { siteConfig } from '@/lib/site-config';

const DEFAULT_RESET_TTL_MINUTES = 30;

function getResetTtlMinutes() {
  const configured = Number(process.env.PASSWORD_RESET_TTL_MINUTES || DEFAULT_RESET_TTL_MINUTES);
  return Number.isInteger(configured) && configured >= 10 && configured <= 120
    ? configured
    : DEFAULT_RESET_TTL_MINUTES;
}

function hashToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const genericMessage =
  'Si existe una cuenta con ese correo, enviaremos un enlace para restablecer la contrasena.';

export async function POST(request: NextRequest) {
  const limited = await rateLimit(request, {
    keyPrefix: 'auth:forgot-password',
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (limited) return limited;

  if (getEmailConfigurationIssues().length > 0) {
    return NextResponse.json(
      { error: 'La recuperacion por correo aun no esta configurada. Contacta al operador.' },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  if (!email) {
    return NextResponse.json({ error: 'Ingresa un correo valido' }, { status: 400 });
  }

  const accountLimited = await rateLimit(request, {
    keyPrefix: 'auth:forgot-password-account',
    identifier: email,
    maxRequests: 3,
    windowMs: 60 * 60 * 1000,
  });
  if (accountLimited) return accountLimited;

  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true, name: true, email: true },
  });
  if (!user) return NextResponse.json({ message: genericMessage });

  const token = crypto.randomBytes(32).toString('base64url');
  const ttlMinutes = getResetTtlMinutes();
  const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

  await prisma.passwordResetToken.deleteMany({
    where: { userId: user.id, usedAt: null },
  });
  const reset = await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt,
    },
    select: { id: true },
  });

  try {
    const resetUrl = `${siteConfig.appUrl}/restablecer?token=${encodeURIComponent(token)}`;
    await sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      expiresInMinutes: ttlMinutes,
    });
  } catch (error) {
    console.error('[auth/forgot-password] no se pudo enviar el correo', error);
    await prisma.passwordResetToken.delete({ where: { id: reset.id } }).catch(() => {});
    return NextResponse.json(
      { error: 'No pudimos enviar el correo en este momento. Intenta nuevamente mas tarde.' },
      { status: 503 }
    );
  }

  return NextResponse.json({ message: genericMessage });
}
