import type { Metadata } from 'next';
import LegalDocument from '@/components/legal-document';
import { siteConfig } from '@/lib/site-config';

export const metadata: Metadata = {
  title: `Contacto | ${siteConfig.name}`,
  description: `Canales de contacto y soporte de ${siteConfig.name}.`,
};

export default function ContactPage() {
  const hasContact = Boolean(siteConfig.supportEmail || siteConfig.supportPhone || siteConfig.address);

  return (
    <LegalDocument
      eyebrow="Ayuda"
      title="Contacto y soporte"
      description="Escribenos por reservas, pagos, devoluciones o solicitudes relacionadas con tus datos."
    >
      <section>
        <h2>Canales disponibles</h2>
        {hasContact ? (
          <dl className="contact-list">
            {siteConfig.supportEmail && (
              <div>
                <dt>Correo</dt>
                <dd><a href={`mailto:${siteConfig.supportEmail}`}>{siteConfig.supportEmail}</a></dd>
              </div>
            )}
            {siteConfig.supportPhone && (
              <div>
                <dt>Telefono</dt>
                <dd><a href={`tel:${siteConfig.supportPhone}`}>{siteConfig.supportPhone}</a></dd>
              </div>
            )}
            {siteConfig.address && (
              <div>
                <dt>Direccion</dt>
                <dd>{siteConfig.address}</dd>
              </div>
            )}
          </dl>
        ) : (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Los datos de soporte del operador deben configurarse antes de habilitar cobros reales.
          </div>
        )}
      </section>

      <section>
        <h2>Para ayudarte mas rapido</h2>
        <p>
          Indica el correo de tu cuenta, fecha, cancha y horario. Para pagos, comparte solamente la orden de
          compra o los ultimos cuatro digitos visibles en el comprobante. Nunca envies CVV, claves bancarias ni
          el numero completo de la tarjeta.
        </p>
      </section>
    </LegalDocument>
  );
}
