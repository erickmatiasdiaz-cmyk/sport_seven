'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!token) {
      setError('El enlace no incluye un token valido.');
      return;
    }
    if (password !== confirmation) {
      setError('Las contrasenas no coinciden.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo actualizar la contrasena');
      setSuccess(true);
      setPassword('');
      setConfirmation('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Error inesperado');
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="rounded-3xl border border-green-200 bg-green-50 p-6 text-center">
        <h2 className="text-xl font-black text-green-950">Contrasena actualizada</h2>
        <p className="mt-2 text-sm text-green-800">Todas las sesiones anteriores fueron cerradas.</p>
        <Link href="/login" className="btn-primary mt-5 inline-flex text-sm">Ingresar nuevamente</Link>
      </div>
    );
  }

  return (
    <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
      {error && <div className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="new-password" className="mb-2 block text-sm font-bold text-[#0F172A]">Nueva contrasena</label>
          <input id="new-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={password} onChange={(event) => setPassword(event.target.value)} className="input-premium" />
        </div>
        <div>
          <label htmlFor="confirm-password" className="mb-2 block text-sm font-bold text-[#0F172A]">Repite la contrasena</label>
          <input id="confirm-password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="input-premium" />
        </div>
        <button type="submit" disabled={loading || !token} className="btn-primary w-full text-sm">
          {loading ? 'Actualizando...' : 'Guardar nueva contrasena'}
        </button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <main className="min-h-screen bg-[#F8FAFC]">
      <header className="premium-top-gradient">
        <div className="relative header-container px-5 pb-8 pt-6">
          <Link href="/login" className="text-sm font-semibold text-white/75 hover:text-white">← Volver a ingresar</Link>
          <h1 className="mt-7 text-2xl font-black text-white">Crea una nueva contrasena</h1>
          <p className="mt-2 text-sm text-white/75">El enlace se invalida despues de utilizarlo.</p>
        </div>
      </header>
      <section className="mx-auto max-w-md px-4 py-6">
        <Suspense fallback={<div className="rounded-3xl bg-white p-6 text-center text-sm text-[#64748B]">Validando enlace...</div>}>
          <ResetPasswordForm />
        </Suspense>
      </section>
    </main>
  );
}
