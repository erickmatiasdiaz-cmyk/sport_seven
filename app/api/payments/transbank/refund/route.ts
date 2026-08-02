import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { rateLimit } from '@/lib/rate-limit';
import { isWebpayRefundSuccessful, refundWebpayTransaction } from '@/lib/transbank';

export async function POST(request: NextRequest) {
  const { user, response } = await requireAdmin(request);
  if (response) return response;

  const body = await request.json().catch(() => null);
  const paymentId = body && typeof body.paymentId === 'string' ? body.paymentId : null;
  if (!paymentId) {
    return NextResponse.json({ error: 'paymentId es requerido' }, { status: 400 });
  }

  const limited = await rateLimit(request, {
    keyPrefix: 'payments:refund',
    identifier: `${user.id}:${paymentId}`,
    maxRequests: 5,
    windowMs: 60 * 60 * 1000,
  });
  if (limited) return limited;

  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: { reservation: { select: { id: true, status: true } } },
  });

  if (!payment) {
    return NextResponse.json({ error: 'Pago no encontrado' }, { status: 404 });
  }
  if (payment.status === 'refunded') {
    return NextResponse.json({
      success: true,
      status: payment.status,
      amount: payment.refundAmount ?? payment.amount,
    });
  }
  if (payment.status !== 'needs_refund') {
    return NextResponse.json(
      { error: 'El pago no esta pendiente de devolucion' },
      { status: 409 }
    );
  }
  if (payment.reservation.status !== 'cancelled') {
    return NextResponse.json(
      { error: 'Cancela primero la reserva antes de devolver el pago' },
      { status: 409 }
    );
  }
  if (!payment.token) {
    return NextResponse.json(
      { error: 'El pago no tiene token Webpay para procesar la devolucion' },
      { status: 409 }
    );
  }

  const claimed = await prisma.payment.updateMany({
    where: { id: payment.id, status: 'needs_refund' },
    data: { status: 'refund_processing', rawStatus: 'REFUND_PROCESSING' },
  });
  if (claimed.count !== 1) {
    return NextResponse.json(
      { error: 'La devolucion ya esta siendo procesada' },
      { status: 409 }
    );
  }

  try {
    const refund = await refundWebpayTransaction(payment.token, payment.amount);
    if (!isWebpayRefundSuccessful(refund)) {
      throw new Error(`Webpay rechazo la devolucion con codigo ${refund.response_code ?? 'desconocido'}`);
    }

    const updated = await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: 'refunded',
        rawStatus: refund.type,
        refundAmount: payment.amount,
        refundType: refund.type,
        refundAuthorizationCode: refund.authorization_code || null,
        refundedAt: new Date(),
      },
      select: {
        status: true,
        refundAmount: true,
        refundType: true,
        refundedAt: true,
      },
    });

    return NextResponse.json({ success: true, ...updated });
  } catch (error) {
    console.error(`[payments/refund] payment=${payment.id}`, error);
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'refund_processing' },
      data: { status: 'needs_refund', rawStatus: 'REFUND_FAILED' },
    }).catch(() => {});

    return NextResponse.json(
      { error: 'No se pudo completar la devolucion en Webpay. El pago sigue pendiente de revision.' },
      { status: 502 }
    );
  }
}
