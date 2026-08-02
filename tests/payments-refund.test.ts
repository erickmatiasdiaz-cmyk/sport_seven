import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  rateLimit: vi.fn(),
  refund: vi.fn(),
  refundSuccessful: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentUpdateMany: vi.fn(),
  paymentUpdate: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ requireAdmin: mocks.requireAdmin }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: mocks.rateLimit }));
vi.mock('@/lib/transbank', () => ({
  refundWebpayTransaction: mocks.refund,
  isWebpayRefundSuccessful: mocks.refundSuccessful,
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    payment: {
      findUnique: mocks.paymentFindUnique,
      updateMany: mocks.paymentUpdateMany,
      update: mocks.paymentUpdate,
    },
  },
}));

import { POST } from '@/app/api/payments/transbank/refund/route';

const payment = {
  id: 'payment-1',
  status: 'needs_refund',
  amount: 20_000,
  refundAmount: null,
  token: 'token-1',
  reservation: { id: 'reservation-1', status: 'cancelled' },
};

function request() {
  return new NextRequest('https://sportseven.example/api/payments/transbank/refund', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ paymentId: payment.id }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireAdmin.mockResolvedValue({
    user: { id: 'admin-1', role: 'admin' },
    response: null,
  });
  mocks.rateLimit.mockResolvedValue(null);
  mocks.paymentFindUnique.mockResolvedValue(payment);
  mocks.paymentUpdateMany.mockResolvedValue({ count: 1 });
  mocks.refund.mockResolvedValue({ type: 'REVERSED' });
  mocks.refundSuccessful.mockReturnValue(true);
  mocks.paymentUpdate.mockResolvedValue({
    status: 'refunded',
    refundAmount: 20_000,
    refundType: 'REVERSED',
    refundedAt: new Date('2026-08-01T12:00:00Z'),
  });
});

describe('POST /api/payments/transbank/refund', () => {
  it('reembolsa una reserva cancelada y registra la auditoria', async () => {
    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.paymentUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'refund_processing' }),
    }));
    expect(mocks.refund).toHaveBeenCalledWith('token-1', 20_000);
    expect(mocks.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'refunded', refundAmount: 20_000 }),
    }));
  });

  it('es idempotente para un pago ya devuelto', async () => {
    mocks.paymentFindUnique.mockResolvedValue({
      ...payment,
      status: 'refunded',
      refundAmount: 20_000,
    });

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.refund).not.toHaveBeenCalled();
  });

  it('no devuelve una reserva que sigue activa', async () => {
    mocks.paymentFindUnique.mockResolvedValue({
      ...payment,
      reservation: { id: 'reservation-1', status: 'confirmed' },
    });

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(mocks.refund).not.toHaveBeenCalled();
  });

  it('restaura needs_refund si Webpay falla', async () => {
    mocks.refund.mockRejectedValue(new Error('provider unavailable'));

    const response = await POST(request());

    expect(response.status).toBe(502);
    expect(mocks.paymentUpdateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: 'payment-1', status: 'refund_processing' },
      data: { status: 'needs_refund', rawStatus: 'REFUND_FAILED' },
    }));
  });
});
