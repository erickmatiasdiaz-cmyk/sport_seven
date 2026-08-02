# Sport Seven

Plataforma web para reservar y pagar canchas deportivas. Incluye agenda por
cancha, bloqueos operativos, cuentas de clientes, panel administrativo,
Webpay Plus, devoluciones, reportes y recuperacion de contrasena.

## Stack

- Next.js 16 App Router, React 19 y TypeScript
- Prisma 5 y PostgreSQL en Supabase
- Transbank Webpay Plus
- Resend para correo transaccional
- Vercel para hosting, funciones y cron

## Inicio local

Requisitos: Node.js 20.9 a 24 y una base PostgreSQL compatible.

```bash
npm ci
npx prisma migrate deploy
npm run dev
```

La aplicacion queda disponible en `http://localhost:3000`.

1. Duplica `.env.example` como `.env`.
2. Completa las conexiones de base y `AUTH_SECRET`.
3. Usa Transbank en `integration` para desarrollo.
4. No uses credenciales de produccion en el entorno local.

## Verificacion

```bash
npm run check
npm audit --audit-level=high
```

`npm run check` ejecuta lint, tipos, pruebas y build de produccion. CI repite
la misma barrera en cada pull request.

## Arquitectura

- Las paginas y Route Handlers viven en `app/`.
- Prisma es el unico acceso de la aplicacion a PostgreSQL.
- `DATABASE_URL` usa Supavisor y el rol limitado `sportseven_app`.
- `DIRECT_URL` usa el rol propietario solo para migraciones.
- Las cookies de sesion son firmadas, HTTP-only, Secure en produccion y
  versionadas para invalidarse al cambiar la contrasena.
- RLS bloquea la Data API de Supabase; la autorizacion tambien se valida en
  cada Route Handler.
- Las escrituras API validan origen. El unico POST externo permitido es el
  retorno oficial de Webpay.
- Reservas y bloqueos se serializan por cancha/fecha y PostgreSQL impide
  solapamientos como defensa final.
- El rate limit se comparte entre funciones serverless mediante
  `app_private.rate_limit_buckets`.

## Flujo de pago

1. La reserva queda `pending_payment` durante `PAYMENT_HOLD_MINUTES`.
2. `/api/payments/transbank/create` persiste un intento antes de llamar a
   Webpay y devuelve su URL/token.
3. Webpay vuelve a `/api/payments/transbank/commit`.
4. El callback se reclama atomicamente y se recupera con `status` de
   Transbank si el `commit` es incierto.
5. Un cobro que no puede confirmar su reserva queda `needs_refund` y un admin
   puede ejecutar la devolucion desde Reportes.

No marques pagos manualmente como aprobados ni confirmes reservas pagadas
directamente en la base.

## Operacion

- El cron `/api/cron/expire-reservations` expira holds y limpia rate limits y
  tokens de recuperacion. Requiere `CRON_SECRET`.
- `/api/health` confirma conectividad basica sin revelar secretos.
- `/admin/estado` muestra al administrador las precondiciones de produccion.
- Las migraciones se aplican fuera del build con `prisma migrate deploy`.
- Nunca uses `prisma db push` en produccion.

## Documentacion

- [Despliegue y rollback](DEPLOY_VERCEL.md)
- [Entrega y transferencia](HANDOFF.md)
- [Variables de entorno](.env.example)

El contenido legal incluido es una base operativa, no reemplaza la revision
de un abogado ni la identidad real del operador.
