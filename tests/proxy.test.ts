import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '@/proxy';

function request(
  path: string,
  method: string,
  headers: Record<string, string> = {}
) {
  return new NextRequest(`https://sportseven.example${path}`, { method, headers });
}

describe('API origin protection', () => {
  it('permite solicitudes mutables del mismo origen', () => {
    const response = proxy(request('/api/reservations', 'POST', {
      origin: 'https://sportseven.example',
    }));

    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-next')).toBe('1');
  });

  it('bloquea POST de un origen externo', async () => {
    const response = proxy(request('/api/reservations', 'POST', {
      origin: 'https://attacker.example',
    }));

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      error: 'Origen de solicitud no autorizado',
    });
  });

  it('bloquea solicitudes cross-site aunque omitan Origin', () => {
    const response = proxy(request('/api/auth/logout', 'POST', {
      'sec-fetch-site': 'cross-site',
    }));

    expect(response.status).toBe(403);
  });

  it('permite el retorno POST oficial de Webpay', () => {
    const response = proxy(request('/api/payments/transbank/commit', 'POST', {
      origin: 'https://webpay3gint.transbank.cl',
      'sec-fetch-site': 'cross-site',
    }));

    expect(response.status).toBe(200);
  });

  it('no concede a Transbank acceso a otros endpoints', () => {
    const response = proxy(request('/api/reservations', 'POST', {
      origin: 'https://webpay3gint.transbank.cl',
    }));

    expect(response.status).toBe(403);
  });

  it('permite lecturas GET sin Origin', () => {
    expect(proxy(request('/api/health', 'GET')).status).toBe(200);
  });
});
