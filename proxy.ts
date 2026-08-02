import { NextRequest, NextResponse } from 'next/server';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const TRANSBANK_RETURN_PATH = '/api/payments/transbank/commit';
const TRANSBANK_ORIGINS = new Set([
  'https://webpay3gint.transbank.cl',
  'https://webpay3g.transbank.cl',
]);

function isSameOrigin(request: NextRequest, origin: string) {
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

export function proxy(request: NextRequest) {
  if (SAFE_METHODS.has(request.method)) return NextResponse.next();

  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  const isTransbankReturn =
    request.nextUrl.pathname === TRANSBANK_RETURN_PATH &&
    origin !== null &&
    TRANSBANK_ORIGINS.has(origin);

  if (
    isTransbankReturn ||
    (origin !== null && isSameOrigin(request, origin)) ||
    (origin === null && fetchSite !== 'cross-site')
  ) {
    return NextResponse.next();
  }

  return NextResponse.json(
    { error: 'Origen de solicitud no autorizado' },
    { status: 403, headers: { 'Cache-Control': 'no-store' } }
  );
}

export const config = {
  matcher: '/api/:path*',
};
