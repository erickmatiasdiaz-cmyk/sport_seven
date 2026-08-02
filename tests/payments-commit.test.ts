import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  commit: vi.fn(),
  status: vi.fn(),
  approved: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentUpdate: vi.fn(),
  paymentUpdateMany: vi.fn(),
  reservationFindUnique: vi.fn(),
  transaction: vi.fn(),
  txPaymentUpdate: vi.fn(),
  txReservationUpdateMany: vi.fn(),
}));

vi.mock('@/lib/transbank', () => ({
  commitWebpayTransaction: mocks.commit,
  getWebpayTransactionStatus: mocks.status,
  isWebpayApproved: mocks.approved,
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    payment: {
      findUnique: mocks.paymentFindUnique,
      findFirst: mocks.paymentFindFirst,
      update: mocks.paymentUpdate,
      updateMany: mocks.paymentUpdateMany,
    },
    reservation: { findUnique: mocks.reservationFindUnique },
    $transaction: mocks.transaction,
  },
}));

import { GET } from '@/app/api/payments/transbank/commit/route';

const payment = {
  id: 'payment-1',
  reservationId: 'reservation-1',
  status: 'pending',
  rawStatus: null,
  buyOrder: 'SS123',
  amount: 20_000,
};
const commit = {
  buy_order: 'SS123',
  session_id: 'reservation-1',
  amount: 20_000,
  status: 'AUTHORIZED',
  response_code: 0,
  authorization_code: 'AUTH1',
  payment_type_code: 'VD',
  installments_number: 0,
};

function request(token = 'token-1') {
  return new NextRequest(
    `https://sportseven.example/api/payments/transbank/commit?token_ws=${token}`
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.paymentFindUnique.mockResolvedValue(payment);
  mocks.reservationFindUnique.mockResolvedValue({ id: 'reservation-1', status: 'pending_payment' });
  mocks.commit.mockResolvedValue(commit);
  mocks.status.mockResolvedValue(commit);
  mocks.approved.mockReturnValue(true);
  mocks.paymentFindFirst.mockResolvedValue(null);
  mocks.paymentUpdate.mockResolvedValue({});
  mocks.paymentUpdateMany.mockResolvedValue({ count: 1 });
  mocks.txPaymentUpdate.mockResolvedValue({});
  mocks.txReservationUpdateMany.mockResolvedValue({ count: 1 });
  mocks.transaction.mockImplementation(async (callback) => callback({
    payment: { update: mocks.txPaymentUpdate },
    reservation: { updateMany: mocks.txReservationUpdateMany },
  }));
});

describe('GET /api/payments/transbank/commit', () => {
  it('no consulta Transbank para tokens desconocidos', async () => {
    mocks.paymentFindUnique.mockResolvedValue(null);

    const response = await GET(request('unknown'));

    expect(response.headers.get('location')).toContain('payment=failure');
    expect(mocks.commit).not.toHaveBeenCalled();
  });

  it('confirma de forma atomica un pago valido', async () => {
    const response = await GET(request());

    expect(response.headers.get('location')).toContain('payment=success');
    expect(mocks.txPaymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'approved' }),
    }));
    expect(mocks.txReservationUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'reservation-1', status: 'pending_payment' },
    }));
  });

  it('marca devolucion si monto u orden no coinciden', async () => {
    mocks.commit.mockResolvedValue({ ...commit, amount: 10_000, buy_order: 'OTHER' });

    const response = await GET(request());

    expect(response.headers.get('location')).toContain('payment=conflict');
    expect(mocks.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'needs_refund' }),
    }));
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('detecta un segundo cobro aprobado para la misma reserva', async () => {
    mocks.paymentFindFirst.mockResolvedValue({ id: 'already-approved' });

    const response = await GET(request());

    expect(response.headers.get('location')).toContain('payment=conflict');
    expect(mocks.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'needs_refund' }),
    }));
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('marca para devolucion un cobro cuya reserva ya no existe', async () => {
    mocks.reservationFindUnique.mockResolvedValue(null);

    const response = await GET(request());

    expect(response.headers.get('location')).toContain('payment=conflict');
    expect(mocks.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'needs_refund' }),
    }));
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('deja un cobro aprobado para conciliacion si falla la confirmacion local', async () => {
    mocks.transaction.mockRejectedValue(new Error('database unavailable'));

    const response = await GET(request());

    expect(response.headers.get('location')).toContain('payment=conflict');
    expect(mocks.paymentUpdate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'needs_refund' }),
    }));
  });

  it('no procesa dos veces un callback que otra instancia ya reclamo', async () => {
    mocks.paymentUpdateMany.mockResolvedValueOnce({ count: 0 });
    mocks.paymentFindUnique
      .mockResolvedValueOnce(payment)
      .mockResolvedValueOnce({ status: 'approved' });

    const response = await GET(request());

    expect(response.headers.get('location')).toContain('payment=success');
    expect(mocks.commit).not.toHaveBeenCalled();
  });

  it('recupera el resultado autorizado consultando estado si commit falla', async () => {
    mocks.commit.mockRejectedValue(new Error('timeout'));
    mocks.status.mockResolvedValue(commit);

    const response = await GET(request());

    expect(response.headers.get('location')).toContain('payment=success');
    expect(mocks.status).toHaveBeenCalledWith('token-1');
    expect(mocks.txPaymentUpdate).toHaveBeenCalled();
  });
});
