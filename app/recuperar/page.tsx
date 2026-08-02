'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'No se pudo enviar el correo');
      setMessage({ type: 'success', text: data.message });
    } catch (error) {
      setMessage({ type: 'error', text: error instanceof Error ? error.message : 'Error inesperado' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#F8FAFC]">
      <header className="premium-top-gradient">
        <div className="relative header-container px-5 pb-8 pt-6">
          <Link href="/login" className="text-sm font-semibold text-white/75 hover:text-white">← Volver a ingresar</Link>
          <h1 className="mt-7 text-2xl font-black text-white">Recupera tu cuenta</h1>
          <p className="mt-2 text-sm text-white/75">Te enviaremos un enlace de un solo uso.</p>
        </div>
      </header>

      <section className="mx-auto max-w-md px-4 py-6">
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
          {message && (
            <div className={`mb-5 rounded-2xl border p-4 text-sm ${message.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-700'}`}>
              {message.text}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-2 block text-sm font-bold text-[#0F172A]">Correo de tu cuenta</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                className="input-premium"
                placeholder="tu@email.com"
              />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full text-sm">
              {loading ? 'Enviando...' : 'Enviar enlace seguro'}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
