# Despliegue en Vercel

## Orden de release

1. Crear un respaldo verificable antes de cualquier DDL.
2. Ejecutar `npm ci` y `npm run check` desde el commit a publicar.
3. Aplicar migraciones con la conexion directa y el rol propietario.
4. Configurar variables en Vercel sin guardarlas en archivos versionados.
5. Crear un deployment de preview y completar el smoke test.
6. Promover a produccion y revisar build logs, runtime errors y cron.
7. Conservar el deployment anterior para rollback inmediato.

## Base de datos

La aplicacion usa dos conexiones diferentes:

```bash
DATABASE_URL="postgresql://sportseven_app.PROJECT_REF:APP_PASSWORD@POOLER:6543/postgres?pgbouncer=true&connection_limit=1"
DIRECT_URL="postgresql://postgres:OWNER_PASSWORD@db.PROJECT_REF.supabase.co:5432/postgres"
```

- `DATABASE_URL`: runtime serverless con el rol limitado `sportseven_app`.
- `DIRECT_URL`: migraciones y administracion; nunca se expone al cliente.

Aplicar cambios antes de desplegar codigo dependiente de ellos:

```bash
npx prisma migrate status
npx prisma migrate deploy
```

No ejecutes seed, `db push` ni `migrate reset` en produccion.

## Variables requeridas

Usa `.env.example` como inventario. Para venta real deben estar completos:

- App: `NEXT_PUBLIC_APP_URL`, identidad legal y contacto de soporte.
- Seguridad: `AUTH_SECRET`, `RATE_LIMIT_SECRET` y `CRON_SECRET`, minimo 32
  caracteres aleatorios cada uno.
- Base: `DATABASE_URL` y `DIRECT_URL`.
- Pagos: ambiente, codigo de comercio y API key de Transbank.
- Correo: `RESEND_API_KEY` y `EMAIL_FROM` con dominio verificado.

No prefijes secretos con `NEXT_PUBLIC_`.

## Transbank

Integracion segura para demo:

```txt
TRANSBANK_ENVIRONMENT=integration
```

Cobros reales:

```txt
TRANSBANK_ENVIRONMENT=production
TRANSBANK_COMMERCE_CODE=<codigo Webpay Plus>
TRANSBANK_API_KEY=<api key secret>
```

Primero completa una compra de bajo monto y una anulacion controlada. El
banner de integracion desaparece solo cuando el ambiente es `production`.

## Correo

Configura en Resend un dominio del comprador y luego:

```txt
RESEND_API_KEY=<secret>
EMAIL_FROM=Sport Seven <reservas@dominio.cl>
```

Prueba solicitud, recepcion, expiracion y uso unico del enlace de recuperacion.

## Verificacion posterior

```txt
GET /api/health                       -> 200 y database=ok
GET /api/cron/expire-reservations     -> 401 sin Bearer valido
GET /admin/estado                     -> todos los controles en verde
```

Smoke test minimo:

1. Home y canchas cargan en movil y escritorio.
2. Registro, login, logout y cambio de contrasena funcionan.
3. Dos solicitudes simultaneas no reservan el mismo horario.
4. Webpay confirma una compra de integracion una sola vez.
5. Un callback repetido no crea otro cobro ni cambia una reserva confirmada.
6. Admin crea/edita una cancha sin modificar horarios de las demas.
7. Admin bloquea un horario, revisa reportes y gestiona `needs_refund`.

## Rollback

- Codigo: promover en Vercel el deployment productivo anterior.
- Base: las migraciones son aditivas; no improvisar SQL inverso con trafico.
  Restaurar el respaldo o preparar una migracion forward correctiva.
- Pagos: antes de rollback revisar `needs_refund`, `refund_processing` e
  `in_process` para no perder conciliacion.
