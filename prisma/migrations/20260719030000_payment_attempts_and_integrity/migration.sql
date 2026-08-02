-- Normaliza intentos heredados antes de activar los indices de integridad.
UPDATE "payments" AS payment
SET "status" = 'cancelled',
    "rawStatus" = COALESCE(payment."rawStatus", 'RESERVATION_CLOSED')
FROM "reservations" AS reservation
WHERE payment."reservationId" = reservation."id"
  AND payment."status" = 'pending'
  AND reservation."status" NOT IN ('pending', 'pending_payment');

WITH ranked_pending AS (
  SELECT "id",
         row_number() OVER (
           PARTITION BY "reservationId"
           ORDER BY "createdAt" DESC, "id" DESC
         ) AS position
  FROM "payments"
  WHERE "status" = 'pending'
)
UPDATE "payments" AS payment
SET "status" = 'cancelled',
    "rawStatus" = COALESCE(payment."rawStatus", 'SUPERSEDED_PENDING_ATTEMPT')
FROM ranked_pending
WHERE payment."id" = ranked_pending."id"
  AND ranked_pending.position > 1;

-- Cobros aprobados de reservas ya canceladas requieren conciliacion.
UPDATE "payments" AS payment
SET "status" = 'needs_refund'
FROM "reservations" AS reservation
WHERE payment."reservationId" = reservation."id"
  AND payment."status" = 'approved'
  AND reservation."status" = 'cancelled';

-- Datos de auditoria para anulaciones y reembolsos Webpay.
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refundAmount" INTEGER;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refundType" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refundAuthorizationCode" TEXT;
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "refundedAt" TIMESTAMP(3);

ALTER TABLE "payments" DROP CONSTRAINT IF EXISTS "payments_status_check";
ALTER TABLE "payments"
ADD CONSTRAINT "payments_status_check"
CHECK ("status" IN (
  'pending', 'in_process', 'approved', 'rejected', 'cancelled',
  'needs_refund', 'refund_processing', 'refunded'
));

-- Cada intento Webpay tiene su propio token y buy_order. Los indices unicos
-- hacen que el callback sea idempotente y evitan reutilizar identificadores.
DROP INDEX IF EXISTS "payments_token_idx";
CREATE UNIQUE INDEX IF NOT EXISTS "payments_token_key" ON "payments"("token");
CREATE UNIQUE INDEX IF NOT EXISTS "payments_buyOrder_key" ON "payments"("buyOrder");

-- Solo puede existir un intento activo y un cobro aprobado por reserva.
-- Los intentos rechazados/cancelados se conservan como historial auditable.
CREATE UNIQUE INDEX "payments_one_pending_per_reservation"
ON "payments"("reservationId")
WHERE ("status" IN ('pending', 'in_process'));

CREATE UNIQUE INDEX "payments_one_approved_per_reservation"
ON "payments"("reservationId")
WHERE ("status" = 'approved');

-- Defensa en profundidad para configuracion de canchas. Las rutas API aplican
-- validaciones mas descriptivas antes de llegar a estas restricciones.
ALTER TABLE "courts"
ADD CONSTRAINT "courts_prices_positive_check"
CHECK ("price60" > 0 AND "price90" > 0);

ALTER TABLE "courts"
ADD CONSTRAINT "courts_duration_enabled_check"
CHECK ("allows60" OR "allows90");

ALTER TABLE "courts"
ADD CONSTRAINT "courts_schedule_check"
CHECK (
  "openingTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  AND "closingTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  AND (
    split_part("openingTime", ':', 1)::int * 60 + split_part("openingTime", ':', 2)::int
  ) < (
    split_part("closingTime", ':', 1)::int * 60 + split_part("closingTime", ':', 2)::int
  )
);

-- Rate limit compartido entre instancias serverless. Se guarda solo un HMAC
-- irreversible del IP o identificador, nunca el dato personal en claro.
CREATE SCHEMA IF NOT EXISTS app_private;
REVOKE ALL ON SCHEMA app_private FROM PUBLIC;

CREATE TABLE IF NOT EXISTS app_private.rate_limit_buckets (
  key_hash TEXT PRIMARY KEY,
  count INTEGER NOT NULL CHECK (count > 0),
  reset_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_limit_buckets_reset_at_idx
ON app_private.rate_limit_buckets(reset_at);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sportseven_app') THEN
    GRANT USAGE ON SCHEMA app_private TO sportseven_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON app_private.rate_limit_buckets TO sportseven_app;
  END IF;
END
$$;

-- Tokens de recuperacion de contrasena: se persiste solo el hash y cada token
-- puede utilizarse una vez. La tabla no queda expuesta a anon/authenticated.
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "password_reset_tokens_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "password_reset_tokens_tokenHash_key"
ON "password_reset_tokens"("tokenHash");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_userId_expiresAt_idx"
ON "password_reset_tokens"("userId", "expiresAt");

ALTER TABLE "password_reset_tokens" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "password_reset_tokens" FROM anon, authenticated;
DROP POLICY IF EXISTS "password_reset_tokens_app_access" ON "password_reset_tokens";
CREATE POLICY "password_reset_tokens_app_access"
ON "password_reset_tokens"
FOR ALL
TO PUBLIC
USING (current_user = 'sportseven_app')
WITH CHECK (current_user = 'sportseven_app');

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sportseven_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON "password_reset_tokens" TO sportseven_app;
  END IF;
END
$$;
