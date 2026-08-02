import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn(),
  emailIssues: vi.fn(),
  sendEmail: vi.fn(),
  hashPassword: vi.fn(),
  userFindFirst: vi.fn(),
  resetDeleteMany: vi.fn(),
  resetCreate: vi.fn(),
  resetDelete: vi.fn(),
  resetFindUnique: vi.fn(),
  transaction: vi.fn(),
  txResetUpdateMany: vi.fn(),
  txUserUpdate: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({ rateLimit: mocks.rateLimit }));
vi.mock('@/lib/email', () => ({
  getEmailConfigurationIssues: mocks.emailIssues,
  sendPasswordResetEmail: mocks.sendEmail,
}));
vi.mock('@/lib/auth', () => ({ hashPassword: mocks.hashPassword }));
vi.mock('@/lib/site-config', () => ({
  siteConfig: { appUrl: 'https://sportseven.example', name: 'Sport Seven' },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findFirst: mocks.userFindFirst },
    passwordResetToken: {
      deleteMany: mocks.resetDeleteMany,
      create: mocks.resetCreate,
      delete: mocks.resetDelete,
      findUnique: mocks.resetFindUnique,
    },
    $transaction: mocks.transaction,
  },
}));

import { POST as forgotPassword } from '@/app/api/auth/forgot-password/route';
import { POST as resetPassword } from '@/app/api/auth/reset-password/route';

function jsonRequest(path: string, body: unknown) {
  return new NextRequest(`https://sportseven.example${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rateLimit.mockResolvedValue(null);
  mocks.emailIssues.mockReturnValue([]);
  mocks.sendEmail.mockResolvedValue(undefined);
  mocks.resetDeleteMany.mockResolvedValue({ count: 0 });
  mocks.resetCreate.mockResolvedValue({ id: 'reset-1' });
  mocks.resetDelete.mockResolvedValue({});
  mocks.hashPassword.mockResolvedValue('hashed-password');
  mocks.txResetUpdateMany.mockResolvedValue({ count: 1 });
  mocks.txUserUpdate.mockResolvedValue({});
  mocks.transaction.mockImplementation(async (callback) => callback({
    passwordResetToken: { updateMany: mocks.txResetUpdateMany },
    user: { update: mocks.txUserUpdate },
  }));
});

describe('recuperacion de contrasena', () => {
  it('responde igual cuando la cuenta no existe', async () => {
    mocks.userFindFirst.mockResolvedValue(null);

    const response = await forgotPassword(jsonRequest('/api/auth/forgot-password', {
      email: 'missing@example.com',
    }));

    expect(response.status).toBe(200);
    expect((await response.json()).message).toContain('Si existe una cuenta');
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('guarda solo el hash y envia un enlace de un solo uso', async () => {
    mocks.userFindFirst.mockResolvedValue({
      id: 'user-1',
      name: 'Cliente',
      email: 'cliente@example.com',
    });

    const response = await forgotPassword(jsonRequest('/api/auth/forgot-password', {
      email: 'cliente@example.com',
    }));

    expect(response.status).toBe(200);
    const data = mocks.resetCreate.mock.calls[0][0].data;
    expect(data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(mocks.sendEmail).toHaveBeenCalledWith(expect.objectContaining({
      resetUrl: expect.stringContaining('/restablecer?token='),
    }));
    expect(mocks.sendEmail.mock.calls[0][0].resetUrl).not.toContain(data.tokenHash);
  });

  it('actualiza la clave una sola vez e invalida sesiones', async () => {
    mocks.resetFindUnique.mockResolvedValue({
      id: 'reset-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    });

    const response = await resetPassword(jsonRequest('/api/auth/reset-password', {
      token: 'a'.repeat(43),
      newPassword: 'clave-segura-123',
    }));

    expect(response.status).toBe(200);
    expect(mocks.txUserUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: {
        password: 'hashed-password',
        sessionVersion: { increment: 1 },
      },
    }));
  });

  it('rechaza tokens vencidos', async () => {
    mocks.resetFindUnique.mockResolvedValue({
      id: 'reset-1',
      userId: 'user-1',
      expiresAt: new Date(Date.now() - 60_000),
      usedAt: null,
    });

    const response = await resetPassword(jsonRequest('/api/auth/reset-password', {
      token: 'a'.repeat(43),
      newPassword: 'clave-segura-123',
    }));

    expect(response.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
