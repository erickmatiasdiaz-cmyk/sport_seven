# Entrega comercial y transferencia

Estado al 1 de agosto de 2026. Este documento separa lo que esta tecnicamente
terminado de lo que requiere identidad, contratos o credenciales del operador.

## Activos actuales

- Repositorio: aplicacion Next.js `Sport Seven`.
- Vercel: proyecto `sport-seven`.
- URL actual: `https://sport-seven-flame.vercel.app`.
- Supabase: proyecto `krxawudnypjazsqwswel`, PostgreSQL 17.
- Plan Supabase observado: Free.
- Respaldo previo a release: esquema privado `sale_backup_20260801`, con
  conteos verificados para las cinco tablas operativas.

Los IDs de proyecto no son secretos. Las claves, passwords y tokens no deben
enviarse por chat, correo ni quedar en este repositorio.

## Evidencia tecnica

- Lint, TypeScript, pruebas y build de produccion pasan.
- Auditoria npm: cero vulnerabilidades conocidas.
- Supabase Security Advisor: cero hallazgos.
- Diez migraciones Prisma registradas y aplicadas.
- RLS activo y Data API cerrada para tablas privadas/operativas.
- Pagos protegidos contra callbacks repetidos e intentos concurrentes.
- Existe recuperacion de contrasena, rate limit compartido y proteccion CSRF.
- Hay paginas legales, contacto, errores, SEO basico y panel de readiness.

## Pendientes para cobrar de verdad

Estos datos no se pueden inventar y deben entregarlos el vendedor o comprador:

1. Razon social, RUT, direccion, email y telefono de soporte.
2. Codigo de comercio y API key productivos de Transbank Webpay Plus.
3. Cuenta Resend, API key y dominio remitente verificado.
4. Dominio comercial definitivo y acceso a su DNS.
5. Revision legal chilena de terminos, privacidad y cancelaciones.
6. Resolver el pago historico marcado `needs_refund` antes del cierre.

Hasta completar 1 a 3, la app debe permanecer con el banner de integracion y
no se debe presentar como una operacion de cobro real.

## Riesgo de continuidad

Supabase Free no incluye backups automaticos. El respaldo interno permite una
reversion de datos de esta migracion, pero no protege contra perdida total del
proyecto. Antes de operar ventas se recomienda una de estas medidas:

1. Subir Supabase a Pro para backups diarios.
2. Programar `supabase db dump` cifrado y fuera de la cuenta de produccion.

El backup interno contiene datos personales y hashes de contrasena. Debe
permanecer privado y eliminarse cuando exista un backup externo aceptado.

## Bloqueo externo de CI

El workflow de GitHub Actions no llega a iniciar porque GitHub informa que la
cuenta esta bloqueada por un problema de facturacion. No es un fallo de lint,
pruebas o build: el runner se detiene antes de ejecutar el primer paso. El
propietario debe regularizar Billing/Actions y volver a ejecutar el PR antes
del traspaso definitivo.

## Traspaso

1. Transferir el repositorio GitHub o moverlo a la organizacion compradora.
2. Transferir el proyecto Vercel desde Settings > General > Transfer Project.
3. Transferir Supabase desde Project Settings > General; el vendedor debe ser
   owner del origen y miembro de la organizacion destino.
4. Transferir o recrear Transbank, Resend y dominio bajo cuentas del comprador.
5. Confirmar que Vercel conserva dominios, cron y variables despues del cambio.
6. Ejecutar el smoke test de `DEPLOY_VERCEL.md` antes de retirar al vendedor.

## Rotacion posterior

El comprador debe rotar, en este orden:

1. Password de PostgreSQL y del rol `sportseven_app`.
2. `DIRECT_URL`, `DATABASE_URL` y cualquier URL heredada de integraciones.
3. `AUTH_SECRET` (cierra todas las sesiones), `RATE_LIMIT_SECRET` y
   `CRON_SECRET`.
4. Credenciales Transbank y Resend.
5. Tokens de GitHub/Vercel/Supabase y accesos de los antiguos propietarios.

Tras rotar, crear un deployment nuevo y verificar `/api/health`, cron, login,
una compra controlada y una devolucion controlada.

## Aceptacion

La venta deberia cerrar solo cuando comprador y vendedor dejen por escrito:

- activos incluidos, dominio y marca;
- propiedad/licencias de imagenes y contenido;
- tratamiento de los usuarios/datos historicos;
- saldo o devoluciones pendientes;
- periodo de soporte posterior;
- responsable legal y tributario desde la fecha de corte.
