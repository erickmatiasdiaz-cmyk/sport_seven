import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

interface RateLimitOptions {
  keyPrefix: string;
  maxRequests: number;
  windowMs: number;
  identifier?: string;
}

const buckets = new Map<string, { count: number; resetAt: number }>();
let sharedBackendWarningLogged = false;

// Evita crecimiento sin limite en procesos de vida larga: al superar el
// umbral se barren las entradas ya vencidas.
const SWEEP_THRESHOLD = 1000;

function sweepExpired(now: number) {
  if (buckets.size < SWEEP_THRESHOLD) return;

  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

function getClientIp(request: NextRequest) {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) return forwardedFor.split(',')[0].trim();

  return request.headers.get('x-real-ip') || 'unknown';
}

function getKey(request: NextRequest, options: RateLimitOptions) {
  const subject = options.identifier?.trim().toLowerCase() || getClientIp(request);
  const secret = process.env.RATE_LIMIT_SECRET || process.env.AUTH_SECRET || 'development-rate-limit';

  return crypto
    .createHmac('sha256', secret)
    .update(`${options.keyPrefix}:${subject}`)
    .digest('hex');
}

function limitedResponse(resetAt: number) {
  const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
  return NextResponse.json(
    { error: 'Demasiados intentos. Intenta nuevamente en unos minutos.' },
    {
      status: 429,
      headers: {
        'Retry-After': retryAfterSeconds.toString(),
      },
    }
  );
}

function memoryRateLimit(key: string, options: RateLimitOptions) {
  const now = Date.now();
  sweepExpired(now);
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return null;
  }

  current.count += 1;

  if (current.count <= options.maxRequests) {
    return null;
  }

  return limitedResponse(current.resetAt);
}

export async function rateLimit(request: NextRequest, options: RateLimitOptions) {
  const key = getKey(request, options);
  const now = new Date();
  const resetAt = new Date(now.getTime() + options.windowMs);

  try {
    const rows = await prisma.$queryRaw<Array<{ count: number; resetAt: Date }>>`
      INSERT INTO app_private.rate_limit_buckets AS bucket (key_hash, count, reset_at)
      VALUES (${key}, 1, ${resetAt})
      ON CONFLICT (key_hash) DO UPDATE SET
        count = CASE
          WHEN bucket.reset_at <= ${now} THEN 1
          ELSE bucket.count + 1
        END,
        reset_at = CASE
          WHEN bucket.reset_at <= ${now} THEN ${resetAt}
          ELSE bucket.reset_at
        END
      RETURNING count, reset_at AS "resetAt"
    `;
    const bucket = rows[0];
    if (bucket && bucket.count > options.maxRequests) {
      return limitedResponse(new Date(bucket.resetAt).getTime());
    }
    return null;
  } catch (error) {
    if (!sharedBackendWarningLogged) {
      sharedBackendWarningLogged = true;
      console.error('[rate-limit] backend compartido no disponible; usando memoria local', error);
    }
    return memoryRateLimit(key, options);
  }
}

export async function cleanupRateLimitBuckets() {
  try {
    return await prisma.$executeRaw`
      DELETE FROM app_private.rate_limit_buckets
      WHERE reset_at < NOW() - INTERVAL '1 day'
    `;
  } catch (error) {
    console.error('[rate-limit] no se pudieron limpiar buckets vencidos', error);
    return 0;
  }
}
