'use client';

import { useEffect } from 'react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app/error]', error);
  }, [error]);

  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#F8FAFC] px-5">
      <div className="max-w-md rounded-3xl border border-[#E2E8F0] bg-white p-7 text-center shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#F7931E]">Error temporal</p>
        <h1 className="mt-3 text-2xl font-black text-[#0F172A]">No pudimos completar esta accion</h1>
        <p className="mt-3 text-sm leading-6 text-[#64748B]">
          Tus datos siguen protegidos. Intenta nuevamente y, si el problema continua, contacta a soporte.
        </p>
        <button type="button" onClick={reset} className="btn-primary mt-6 w-full text-sm">
          Intentar nuevamente
        </button>
      </div>
    </main>
  );
}
