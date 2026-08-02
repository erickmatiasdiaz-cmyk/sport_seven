'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AuthGuard from '@/components/auth-guard';

interface ReadinessResponse {
  ready: boolean;
  checks: Record<string, boolean>;
  issues: string[];
}

const labels: Record<string, string> = {
  authSecret: 'Secreto de sesiones',
  cronSecret: 'Proteccion del cron',
  appUrl: 'URL publica HTTPS',
  bootstrapDisabled: 'Datos bootstrap deshabilitados',
  supportContact: 'Canal de soporte',
  legalIdentity: 'Identidad legal',
  passwordRecovery: 'Recuperacion por correo',
  transbankProduction: 'Transbank productivo',
  database: 'Conexion de base de datos',
  prismaMigrations: 'Historial Prisma',
  paymentIntegrity: 'Indices de integridad de pagos',
  paymentReconciliation: 'Pagos conciliados',
  sharedRateLimit: 'Rate limit compartido',
};

function ReadinessContent() {
  const [data, setData] = useState<ReadinessResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/readiness', { cache: 'no-store' })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || 'No se pudo verificar el sistema');
        setData(payload);
      })
      .catch((reason) => setError(reason instanceof Error ? reason.message : 'Error de verificacion'));
  }, []);

  return (
    <main className="page-content min-h-screen bg-[#F8FAFC]">
      <header className="premium-top-gradient">
        <div className="relative header-container px-5 pb-7 pt-6">
          <Link href="/admin" className="text-sm font-semibold text-white/75 hover:text-white">← Panel admin</Link>
          <p className="mt-6 text-xs font-bold uppercase tracking-[0.2em] text-white/60">Release</p>
          <h1 className="mt-2 text-2xl font-black text-white">Estado de produccion</h1>
          <p className="mt-1 text-sm text-white/75">Comprobaciones que deben quedar verdes antes de cobrar.</p>
        </div>
      </header>

      <section className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        {error && <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
        {!data && !error && <div className="rounded-2xl bg-white p-6 text-center text-sm text-[#64748B]">Verificando...</div>}
        {data && (
          <>
            <div className={`rounded-3xl border p-5 ${data.ready ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50'}`}>
              <p className={`text-lg font-black ${data.ready ? 'text-green-900' : 'text-amber-950'}`}>
                {data.ready ? 'Listo para produccion' : 'Aun hay configuraciones pendientes'}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(data.checks).map(([name, passed]) => (
                <div key={name} className="flex items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
                  <span className={`grid h-8 w-8 place-items-center rounded-full text-sm font-black ${passed ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                    {passed ? 'OK' : '!'}
                  </span>
                  <span className="text-sm font-bold text-[#334155]">{labels[name] || name}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </main>
  );
}

export default function ReadinessPage() {
  return (
    <AuthGuard requireAuth={true} requireAdmin={true}>
      <ReadinessContent />
    </AuthGuard>
  );
}
