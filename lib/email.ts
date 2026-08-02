import { siteConfig } from '@/lib/site-config';

const EMAIL_TIMEOUT_MS = 12_000;

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function getEmailConfigurationIssues() {
  const issues: string[] = [];
  if (!process.env.RESEND_API_KEY) issues.push('Falta RESEND_API_KEY');
  if (!process.env.EMAIL_FROM) issues.push('Falta EMAIL_FROM');
  return issues;
}

export async function sendPasswordResetEmail({
  to,
  name,
  resetUrl,
  expiresInMinutes,
}: {
  to: string;
  name: string;
  resetUrl: string;
  expiresInMinutes: number;
}) {
  const issues = getEmailConfigurationIssues();
  if (issues.length > 0) throw new Error(issues.join(', '));

  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(resetUrl);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject: `Restablece tu contrasena de ${siteConfig.name}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0f172a">
          <h1 style="font-size:24px">Restablece tu contrasena</h1>
          <p>Hola ${safeName}, recibimos una solicitud para cambiar la contrasena de tu cuenta.</p>
          <p style="margin:28px 0">
            <a href="${safeUrl}" style="background:#f7931e;color:white;padding:13px 20px;border-radius:12px;text-decoration:none;font-weight:bold">
              Crear nueva contrasena
            </a>
          </p>
          <p>El enlace vence en ${expiresInMinutes} minutos y solo puede utilizarse una vez.</p>
          <p>Si no solicitaste este cambio, ignora el correo. Tu contrasena actual seguira funcionando.</p>
        </div>
      `,
      text: `Hola ${name}. Restablece tu contrasena en ${resetUrl}. El enlace vence en ${expiresInMinutes} minutos.`,
    }),
    signal: AbortSignal.timeout(EMAIL_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`El proveedor de correo respondio ${response.status}`);
  }
}
