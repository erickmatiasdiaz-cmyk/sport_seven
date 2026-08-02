import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getTransbankConfigurationIssues } from '@/lib/transbank';
import { getEmailConfigurationIssues } from '@/lib/email';

interface DatabaseChecks {
  prismaMigrations: boolean;
  latestMigration: boolean;
  paymentPendingIndex: boolean;
  paymentApprovedIndex: boolean;
  rateLimitTable: boolean;
  unresolvedPayments: number;
}

export async function GET(request: NextRequest) {
  const { response } = await requireAdmin(request);
  if (response) return response;

  const checks: Record<string, boolean> = {
    authSecret: (process.env.AUTH_SECRET?.length || 0) >= 32,
    cronSecret: (process.env.CRON_SECRET?.length || 0) >= 32,
    appUrl: Boolean(process.env.NEXT_PUBLIC_APP_URL?.startsWith('https://')),
    bootstrapDisabled: process.env.ENABLE_BOOTSTRAP_DATA !== 'true',
    supportContact: Boolean(
      process.env.NEXT_PUBLIC_SUPPORT_EMAIL || process.env.NEXT_PUBLIC_SUPPORT_PHONE
    ),
    legalIdentity: Boolean(process.env.NEXT_PUBLIC_BUSINESS_LEGAL_NAME),
    passwordRecovery: false,
    transbankProduction: false,
    database: false,
    prismaMigrations: false,
    paymentIntegrity: false,
    paymentReconciliation: false,
    sharedRateLimit: false,
  };
  const issues: string[] = [];

  try {
    const transbankIssues = getTransbankConfigurationIssues();
    checks.transbankProduction = transbankIssues.length === 0;
    issues.push(...transbankIssues);
  } catch (error) {
    issues.push(error instanceof Error ? error.message : 'Configuracion Transbank invalida');
  }

  const emailIssues = getEmailConfigurationIssues();
  checks.passwordRecovery = emailIssues.length === 0;
  issues.push(...emailIssues);

  try {
    const rows = await prisma.$queryRaw<DatabaseChecks[]>`
      SELECT
        to_regclass('public._prisma_migrations') IS NOT NULL AS "prismaMigrations",
        EXISTS (
          SELECT 1
          FROM public._prisma_migrations
          WHERE migration_name = '20260801010000_secure_prisma_migrations'
            AND finished_at IS NOT NULL
            AND rolled_back_at IS NULL
        ) AS "latestMigration",
        to_regclass('public.payments_one_pending_per_reservation') IS NOT NULL AS "paymentPendingIndex",
        to_regclass('public.payments_one_approved_per_reservation') IS NOT NULL AS "paymentApprovedIndex",
        to_regclass('app_private.rate_limit_buckets') IS NOT NULL AS "rateLimitTable",
        (
          SELECT count(*)::int
          FROM public.payments
          WHERE status IN ('needs_refund', 'refund_processing')
        ) AS "unresolvedPayments"
    `;
    const database = rows[0];
    checks.database = true;
    checks.prismaMigrations = Boolean(
      database?.prismaMigrations && database?.latestMigration
    );
    checks.paymentIntegrity = Boolean(
      database?.paymentPendingIndex && database?.paymentApprovedIndex
    );
    checks.paymentReconciliation = database?.unresolvedPayments === 0;
    checks.sharedRateLimit = Boolean(database?.rateLimitTable);
  } catch (error) {
    console.error('[admin/readiness] database', error);
    issues.push('No se pudo verificar la base de datos');
  }

  for (const [name, passed] of Object.entries(checks)) {
    if (!passed && !issues.some((issue) => issue.includes(name))) {
      issues.push(`Verificacion pendiente: ${name}`);
    }
  }

  return NextResponse.json(
    { ready: Object.values(checks).every(Boolean), checks, issues },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
