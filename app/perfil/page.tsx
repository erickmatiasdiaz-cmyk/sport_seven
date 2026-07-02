'use client';

import { useState } from 'react';
import AuthGuard from '@/components/auth-guard';
import { useAuth } from '@/contexts/AuthContext';

function ProfileContent() {
  const { user } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setMessage(null);

    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Las contraseñas nuevas no coinciden' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al cambiar la contraseña');
      }

      setMessage({ type: 'success', text: 'Contraseña actualizada. Tus otras sesiones fueron cerradas.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Error al cambiar la contraseña' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="page-content bg-[#F8FAFC]">
      <header className="premium-top-gradient">
        <div className="relative header-container px-5 pt-6 pb-5">
          <h1 className="text-2xl font-extrabold text-white leading-tight">Mi Perfil</h1>
          <p className="text-white/80 text-sm mt-1 font-medium">Tus datos y seguridad de la cuenta</p>
        </div>
      </header>

      <div className="px-4 pt-5 space-y-5 max-w-lg mx-auto">
        {/* Datos de la cuenta */}
        <section className="bg-white rounded-2xl shadow-sm border border-[#E2E8F0] p-5">
          <h2 className="text-base font-bold text-[#0F172A] mb-4">Datos de la cuenta</h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-[10px] text-[#94A3B8] font-medium uppercase">Nombre</dt>
              <dd className="font-semibold text-[#0F172A]">{user?.name}</dd>
            </div>
            <div>
              <dt className="text-[10px] text-[#94A3B8] font-medium uppercase">Email</dt>
              <dd className="font-semibold text-[#0F172A]">{user?.email}</dd>
            </div>
            {user?.phone && (
              <div>
                <dt className="text-[10px] text-[#94A3B8] font-medium uppercase">Teléfono</dt>
                <dd className="font-semibold text-[#0F172A]">{user.phone}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Cambio de contraseña */}
        <section className="bg-white rounded-2xl shadow-sm border border-[#E2E8F0] p-5">
          <h2 className="text-base font-bold text-[#0F172A] mb-4">Cambiar contraseña</h2>

          {message && (
            <div
              className={`mb-4 px-4 py-3 rounded-xl text-sm font-medium ${
                message.type === 'success'
                  ? 'bg-green-50 border border-green-200 text-green-800'
                  : 'bg-red-50 border border-red-200 text-red-700'
              }`}
            >
              {message.text}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="currentPassword" className="block text-xs font-semibold text-[#475569] mb-1.5">
                Contraseña actual
              </label>
              <input
                id="currentPassword"
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="w-full px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#1FA3C8]"
              />
            </div>
            <div>
              <label htmlFor="newPassword" className="block text-xs font-semibold text-[#475569] mb-1.5">
                Nueva contraseña
              </label>
              <input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className="w-full px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#1FA3C8]"
              />
              <p className="text-[11px] text-[#94A3B8] mt-1">Mínimo 8 caracteres</p>
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-xs font-semibold text-[#475569] mb-1.5">
                Repetir nueva contraseña
              </label>
              <input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                className="w-full px-4 py-3 rounded-xl border border-[#E2E8F0] text-sm focus:outline-none focus:ring-2 focus:ring-[#1FA3C8]"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full btn-primary text-sm disabled:opacity-50"
            >
              {saving ? 'Guardando...' : 'Actualizar contraseña'}
            </button>
          </form>
        </section>
      </div>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <AuthGuard requireAuth={true}>
      <ProfileContent />
    </AuthGuard>
  );
}
