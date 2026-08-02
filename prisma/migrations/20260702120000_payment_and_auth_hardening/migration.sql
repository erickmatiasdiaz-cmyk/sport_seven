-- Congela el monto a cobrar al momento de crear la reserva, para que un
-- cambio de precio de la cancha no altere reservas ya tomadas.
ALTER TABLE "reservations" ADD COLUMN IF NOT EXISTS "amount" INTEGER;

-- Versionado de sesion: al cambiar la contraseña se incrementa y los tokens
-- emitidos antes dejan de ser validos.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "sessionVersion" INTEGER NOT NULL DEFAULT 0;

-- Nuevo estado de pago: el cobro fue autorizado por Webpay pero la reserva no
-- pudo confirmarse (el horario fue tomado por otro o la reserva fue cancelada
-- mientras se pagaba). Requiere devolucion manual.
ALTER TABLE "payments" DROP CONSTRAINT "payments_status_check";
ALTER TABLE "payments"
ADD CONSTRAINT "payments_status_check"
CHECK ("status" IN ('pending', 'approved', 'rejected', 'cancelled', 'refunded', 'in_process', 'needs_refund'));
