import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  rateLimit: vi.fn(),
  isPastSlot: vi.fn(),
  getPaymentHoldExpirationDate: vi.fn(),
  getReservationPaymentAmount: vi.fn(),
  createWebpayTransaction: vi.fn(),
  reservationFindUnique: vi.fn(),
  reservationUpdateMany: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentUpdateMany: vi.fn(),
  paymentCreate: vi.fn(),
  paymentUpdate: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ requireUser: mocks.requireUser }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: mocks.rateLimit }));
vi.mock('@/lib/availability', () => ({ isPastSlot: mocks.isPastSlot }));
vi.mock('@/lib/reservations', () => ({
  getPaymentHoldExpirationDate: mocks.getPaymentHoldExpirationDate,
  getReservationPaymentAmount: mocks.getReservationPaymentAmount,
}));
vi.mock('@/lib/transbank', () => ({ createWebpayTransaction: mocks.createWebpayTransaction }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    reservation: {
      findUnique: mocks.reservationFindUnique,
      updateMany: mocks.reservationUpdateMany,
    },
    payment: {
      findFirst: mocks.paymentFindFirst,
      updateMany: mocks.paymentUpdateMany,
      create: mocks.paymentCreate,
      update: mocks.paymentUpdate,
    },
  },
}));

import { POST } from '@/app/api/payments/transbank/create/route';

const reservation = {
  id: 'reservation-1',
  userId: 'user-1',
  status: 'pending_payment',
  createdAt: new Date('2026-07-19T12:00:00Z'),
  date: '2026-07-20',
  startTime: '18:00',
  durationMinutes: 60,
  amount: 20_000,
  court: { price60: 20_000, price90: 30_000 },
};

function request() {
  return new NextRequest('https://sportseven.example/api/payments/transbank/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ reservationId: reservation.id }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.requireUser.mockResolvedValue({ user: { id: 'user-1', role: 'user' }, response: null });
  mocks.rateLimit.mockResolvedValue(null);
  mocks.reservationFindUnique.mockResolvedValue(reservation);
  mocks.getPaymentHoldExpirationDate.mockReturnValue(new Date('2026-07-19T11:50:00Z'));
  mocks.isPastSlot.mockReturnValue(false);
  mocks.getReservationPaymentAmount.mockReturnValue(20_000);
  mocks.paymentUpdateMany.mockResolvedValue({ count: 0 });
  mocks.reservationUpdateMany.mockResolvedValue({ count: 1 });
});

describe('POST /api/payments/transbank/create', () => {
  it('reutiliza el unico intento pendiente en vez de emitir otro token', async () => {
    const pending = {
      status: 'pending',
      token: 'token-existing',
      checkoutUrl: 'https://webpay.example/pay',
    };
    mocks.paymentFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(pending)
      .mockResolvedValueOnce(pending);

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      url: 'https://webpay.example/pay',
      token: 'token-existing',
    });
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
    expect(mocks.createWebpayTransaction).not.toHaveBeenCalled();
  });

  it('no inicia otro cobro mientras Transbank confirma el intento activo', async () => {
    const processing = {
      status: 'in_process',
      token: 'token-processing',
      checkoutUrl: 'https://webpay.example/pay',
    };
    mocks.paymentFindFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(processing)
      .mockResolvedValueOnce(processing);

    const response = await POST(request());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: 'El pago se esta confirmando. No inicies un cobro nuevo.',
    });
    expect(mocks.paymentCreate).not.toHaveBeenCalled();
  });

  it('expira el hold antes de crear una transaccion', async () => {
    mocks.paymentFindFirst.mockResolvedValueOnce(null);
    mocks.getPaymentHoldExpirationDate.mockReturnValue(new Date('2026-07-19T12:01:00Z'));

    const response = await POST(request());

    expect(response.status).toBe(410);
    expect(mocks.reservationUpdateMany).toHaveBeenCalled();
    expect(mocks.createWebpayTransaction).not.toHaveBeenCalled();
  });

  it('persiste el intento antes de entregar el token Webpay', async () => {
    mocks.paymentFindFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    mocks.paymentCreate.mockResolvedValue({ id: 'payment-1' });
    mocks.createWebpayTransaction.mockResolvedValue({
      token: 'token-new',
      url: 'https://webpay.example/pay',
    });
    mocks.paymentUpdate.mockResolvedValue({});

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.paymentCreate).toHaveBeenCalledBefore(mocks.createWebpayTransaction);
    const createData = mocks.paymentCreate.mock.calls[0][0].data;
    expect(createData.externalReference).toBe(createData.buyOrder);
    expect(createData.externalReference).not.toBe(reservation.id);
    expect(mocks.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ token: 'token-new' }),
    }));
  });
});
