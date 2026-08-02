import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  commitWebpayTransaction,
  getWebpayTransactionStatus,
  isWebpayApproved,
} from '@/lib/transbank';

type PaymentResult = 'success' | 'failure' | 'conflict' | 'processing';
const COMMIT_CLAIM_TIMEOUT_MS = 2 * 60 * 1000;

function getAppUrl(request: NextRequest) {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (configuredUrl) return configuredUrl.replace(/\/$/, '');
  return new URL(request.url).origin;
}

function redirectToResult(request: NextRequest, result: PaymentResult) {
  return NextResponse.redirect(`${getAppUrl(request)}/mis-reservas?payment=${result}`, 303);
}

function isOverlapConflict(error: unknown) {
  const candidate = error as { code?: string; message?: string };
  const message = String(candidate?.message ?? '');
  return (
    candidate?.code === 'P2034' ||
    message.includes('reservations_no_overlap')
  );
}

async function readTokens(request: NextRequest) {
  const params = new URL(request.url).searchParams;
  let tokenWs = params.get('token_ws') || undefined;
  let tbkToken = params.get('TBK_TOKEN') || undefined;

  if (request.method === 'POST') {
    const form = await request.formData().catch(() => null);
    if (form) {
      tokenWs = (form.get('token_ws') as string | null) || tokenWs;
      tbkToken = (form.get('TBK_TOKEN') as string | null) || tbkToken;
    }
  }

  return { tokenWs, tbkToken };
}

async function markAborted(token: string) {
  await prisma.payment.updateMany({
    where: { token, status: { in: ['pending', 'in_process'] } },
    data: { status: 'cancelled', rawStatus: 'ABORTED' },
  });
  // La reserva conserva su hold original y puede iniciar un intento nuevo
  // mientras no hayan vencido PAYMENT_HOLD_MINUTES.
}

function resultForPaymentStatus(status: string): PaymentResult {
  if (status === 'approved') return 'success';
  if (status === 'needs_refund' || status === 'refund_processing') return 'conflict';
  if (status === 'pending' || status === 'in_process') return 'processing';
  return 'failure';
}

async function claimPaymentCommit(paymentId: string) {
  const staleBefore = new Date(Date.now() - COMMIT_CLAIM_TIMEOUT_MS);
  const claimed = await prisma.payment.updateMany({
    where: {
      id: paymentId,
      OR: [
        { status: 'pending' },
        { status: 'in_process', updatedAt: { lt: staleBefore } },
      ],
    },
    data: { status: 'in_process', rawStatus: 'COMMITTING' },
  });
  return claimed.count === 1;
}

async function waitForCommitResult(paymentId: string) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    const current = await prisma.payment.findUnique({
      where: { id: paymentId },
      select: { status: true },
    });
    if (!current || current.status !== 'in_process') {
      return current ? resultForPaymentStatus(current.status) : 'failure';
    }
  }
  return 'processing';
}

async function markNeedsRefund(paymentId: string, reservationId: string, reason: string) {
  console.error(`[payments/commit] needs_refund reservation=${reservationId}: ${reason}`);
  await prisma.payment.update({
    where: { id: paymentId },
    data: { status: 'needs_refund' },
  });
}

async function handleCommit(request: NextRequest) {
  const { tokenWs, tbkToken } = await readTokens(request);

  if (!tokenWs || tbkToken) {
    const abortToken = tbkToken || tokenWs;
    if (abortToken) await markAborted(abortToken);
    return redirectToResult(request, 'failure');
  }

  // Nunca se hace commit de un token que no fue emitido y persistido por esta
  // aplicacion. Esto evita correlacion por buy_order controlado externamente.
  const payment = await prisma.payment.findUnique({ where: { token: tokenWs } });
  if (!payment) {
    console.error('[payments/commit] token desconocido');
    return redirectToResult(request, 'failure');
  }

  if (!['pending', 'in_process'].includes(payment.status)) {
    return redirectToResult(request, resultForPaymentStatus(payment.status));
  }

  const claimed = await claimPaymentCommit(payment.id);
  if (!claimed) {
    return redirectToResult(request, await waitForCommitResult(payment.id));
  }

  let commit;
  try {
    commit = await commitWebpayTransaction(tokenWs);
  } catch (commitError) {
    try {
      commit = await getWebpayTransactionStatus(tokenWs);
    } catch (statusError) {
      console.error('[payments/commit] no se pudo confirmar ni consultar Webpay', {
        commitError,
        statusError,
      });
      await prisma.payment.updateMany({
        where: { id: payment.id, status: 'in_process' },
        data: { status: 'pending', rawStatus: 'COMMIT_RETRY' },
      });
      return redirectToResult(request, 'processing');
    }
  }

  if (commit.status === 'INITIALIZED') {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: 'in_process' },
      data: { status: 'pending', rawStatus: 'INITIALIZED' },
    });
    return redirectToResult(request, 'processing');
  }

  const approved = isWebpayApproved(commit);
  const expectedBuyOrder = payment.buyOrder;
  const identityMismatch = approved && (
    (expectedBuyOrder !== null && commit.buy_order !== expectedBuyOrder) ||
    commit.session_id !== payment.reservationId
  );
  const amountMismatch = approved && commit.amount !== payment.amount;

  const paymentData = {
    provider: 'transbank',
    buyOrder: payment.buyOrder ?? commit.buy_order,
    amount: commit.amount > 0 ? commit.amount : payment.amount,
    status: approved
      ? identityMismatch || amountMismatch
        ? 'needs_refund'
        : 'approved'
      : 'rejected',
    rawStatus: commit.status,
    providerPaymentId: commit.authorization_code || null,
    authorizationCode: commit.authorization_code || null,
    paymentTypeCode: commit.payment_type_code || null,
    installments: commit.installments_number ?? null,
    paidAt: approved ? new Date() : null,
  };

  if (!approved) {
    await prisma.payment.update({ where: { id: payment.id }, data: paymentData });
    return redirectToResult(request, 'failure');
  }

  if (identityMismatch || amountMismatch) {
    await prisma.payment.update({ where: { id: payment.id }, data: paymentData });
    console.error(
      `[payments/commit] respuesta inconsistente reservation=${payment.reservationId} identityMismatch=${identityMismatch} expectedAmount=${payment.amount} paidAmount=${commit.amount}`
    );
    return redirectToResult(request, 'conflict');
  }

  // Desde este punto el dinero ya fue aprobado externamente. Guardamos
  // primero un estado conservador: si el proceso cae antes de confirmar la
  // reserva, el cobro queda visible para conciliacion en vez de perderse.
  await prisma.payment.update({
    where: { id: payment.id },
    data: { ...paymentData, status: 'needs_refund' },
  });

  const reservation = await prisma.reservation.findUnique({
    where: { id: payment.reservationId },
  });
  if (!reservation) {
    console.error(`[payments/commit] cobro sin reserva: ${payment.reservationId}`);
    return redirectToResult(request, 'conflict');
  }

  const anotherApproved = await prisma.payment.findFirst({
    where: {
      reservationId: reservation.id,
      status: 'approved',
      id: { not: payment.id },
    },
    select: { id: true },
  });
  if (anotherApproved) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: { ...paymentData, status: 'needs_refund' },
    });
    return redirectToResult(request, 'conflict');
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({ where: { id: payment.id }, data: paymentData });

      const confirmed = await tx.reservation.updateMany({
        where: { id: reservation.id, status: 'pending_payment' },
        data: { status: 'confirmed' },
      });
      if (confirmed.count !== 1) {
        throw new Error('RESERVATION_NOT_PAYABLE');
      }
    });
  } catch (error) {
    const message = String((error as { message?: string })?.message ?? '');
    if (isOverlapConflict(error) || message.startsWith('RESERVATION_NOT_PAYABLE')) {
      // La transaccion anterior se revirtio y se conserva el estado
      // needs_refund persistido antes de intentar confirmar la reserva.
      await markNeedsRefund(
        payment.id,
        reservation.id,
        isOverlapConflict(error)
          ? 'el horario fue tomado por otra reserva durante el pago'
          : 'la reserva ya no estaba pendiente de pago'
      );
      return redirectToResult(request, 'conflict');
    }

    // Una carrera con otro intento aprobado activa el indice parcial unico.
    if ((error as { code?: string })?.code === 'P2002') {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { ...paymentData, status: 'needs_refund' },
      });
      return redirectToResult(request, 'conflict');
    }

    // Webpay ya aprobo el cargo. Ante cualquier error local no controlado es
    // mas seguro dejarlo para conciliacion que presentarlo como un simple
    // rechazo y permitir que el usuario vuelva a pagar inadvertidamente.
    console.error('[payments/commit] cargo aprobado sin confirmacion local', error);
    try {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { ...paymentData, status: 'needs_refund' },
      });
    } catch (reconciliationError) {
      console.error(
        `[payments/commit] no se pudo persistir needs_refund payment=${payment.id}`,
        reconciliationError
      );
    }
    return redirectToResult(request, 'conflict');
  }

  return redirectToResult(request, 'success');
}

async function handle(request: NextRequest) {
  try {
    return await handleCommit(request);
  } catch (error) {
    console.error('[payments/commit]', error);
    return redirectToResult(request, 'failure');
  }
}

export async function POST(request: NextRequest) {
  return handle(request);
}

export async function GET(request: NextRequest) {
  return handle(request);
}
