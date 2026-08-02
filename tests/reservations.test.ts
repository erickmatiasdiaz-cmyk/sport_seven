import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getCancellationWindowHours,
  getPaymentHoldMinutes,
  getReservationPaymentAmount,
  isWithinCancellationWindow,
} from '@/lib/reservations';
import { timeToMinutes, type AppDateTime } from '@/lib/time';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getReservationPaymentAmount', () => {
  it('en modo full cobra el precio segun duracion', () => {
    vi.stubEnv('PAYMENT_MODE', 'full');
    expect(getReservationPaymentAmount(20000, 30000, 60)).toBe(20000);
    expect(getReservationPaymentAmount(20000, 30000, 90)).toBe(30000);
  });

  it('en modo deposit cobra el monto fijo configurado', () => {
    vi.stubEnv('PAYMENT_MODE', 'deposit');
    vi.stubEnv('RESERVATION_DEPOSIT_AMOUNT', '7000');
    expect(getReservationPaymentAmount(20000, 30000, 60)).toBe(7000);
    expect(getReservationPaymentAmount(20000, 30000, 90)).toBe(7000);
  });

  it('usa un deposito seguro si la configuracion es invalida', () => {
    vi.stubEnv('PAYMENT_MODE', 'deposit');
    vi.stubEnv('RESERVATION_DEPOSIT_AMOUNT', '-100');
    expect(getReservationPaymentAmount(20000, 30000, 60)).toBe(5000);

    vi.stubEnv('RESERVATION_DEPOSIT_AMOUNT', 'no-es-un-numero');
    expect(getReservationPaymentAmount(20000, 30000, 60)).toBe(5000);
  });

  it('tolera precios nulos', () => {
    vi.stubEnv('PAYMENT_MODE', 'full');
    expect(getReservationPaymentAmount(null, null, 60)).toBe(0);
  });
});

describe('getPaymentHoldMinutes', () => {
  it('usa 15 minutos por defecto (cubre el flujo completo de Webpay)', () => {
    vi.stubEnv('PAYMENT_HOLD_MINUTES', '');
    expect(getPaymentHoldMinutes()).toBe(15);
  });

  it('respeta el valor configurado e ignora valores invalidos', () => {
    vi.stubEnv('PAYMENT_HOLD_MINUTES', '10');
    expect(getPaymentHoldMinutes()).toBe(10);

    vi.stubEnv('PAYMENT_HOLD_MINUTES', '-3');
    expect(getPaymentHoldMinutes()).toBe(15);

    vi.stubEnv('PAYMENT_HOLD_MINUTES', 'abc');
    expect(getPaymentHoldMinutes()).toBe(15);
  });
});

describe('isWithinCancellationWindow', () => {
  const now: AppDateTime = { date: '2026-07-02', minutes: timeToMinutes('10:00') };

  it('permite cancelar con mas anticipacion que la ventana (24h por defecto)', () => {
    expect(isWithinCancellationWindow('2026-07-03', '10:00', now)).toBe(true);
    expect(isWithinCancellationWindow('2026-07-05', '18:00', now)).toBe(true);
  });

  it('bloquea cancelaciones dentro de la ventana', () => {
    expect(isWithinCancellationWindow('2026-07-02', '18:00', now)).toBe(false);
    expect(isWithinCancellationWindow('2026-07-03', '09:59', now)).toBe(false);
  });

  it('con ventana 0 siempre permite cancelar', () => {
    vi.stubEnv('CANCELLATION_WINDOW_HOURS', '0');
    expect(isWithinCancellationWindow('2026-07-02', '10:30', now)).toBe(true);
  });

  it('la ventana es configurable', () => {
    vi.stubEnv('CANCELLATION_WINDOW_HOURS', '2');
    expect(getCancellationWindowHours()).toBe(2);
    expect(isWithinCancellationWindow('2026-07-02', '12:00', now)).toBe(true);
    expect(isWithinCancellationWindow('2026-07-02', '11:59', now)).toBe(false);
  });
});
