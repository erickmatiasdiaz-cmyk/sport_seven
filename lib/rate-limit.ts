import { NextRequest, NextResponse } from 'next/server';

interface RateLimitOptions {
  keyPrefix: string;
  maxRequests: number;
  windowMs: number;
}

// Limite en memoria: en serverless cada instancia cuenta aparte y un cold
// start lo resetea, asi que es solo una primera barrera (para un limite
// estricto haria falta un backend compartido tipo Upstash/Redis).
const buckets = new Map<string, { count: number; resetAt: number }>();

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

export function rateLimit(request: NextRequest, options: RateLimitOptions) {
  const now = Date.now();
  sweepExpired(now);
  const key = `${options.keyPrefix}:${getClientIp(request)}`;
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs });
    return null;
  }

  current.count += 1;

  if (current.count <= options.maxRequests) {
    return null;
  }

  const retryAfterSeconds = Math.ceil((current.resetAt - now) / 1000);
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
