import type { Metadata } from 'next';
import LegalDocument from '@/components/legal-document';
import { siteConfig } from '@/lib/site-config';

export const metadata: Metadata = {
  title: `Terminos y condiciones | ${siteConfig.name}`,
  description: `Condiciones de uso y reserva de ${siteConfig.name}.`,
};

export default function TermsPage() {
  return (
    <LegalDocument
      eyebrow="Informacion contractual"
      title="Terminos y condiciones"
      description="Estas condiciones regulan el uso de la plataforma, las reservas y los pagos asociados al complejo deportivo."
    >
      <p className="legal-updated">Ultima actualizacion: 1 de agosto de 2026.</p>

      <section>
        <h2>1. Operador y aceptacion</h2>
        <p>
          La plataforma es operada por {siteConfig.legalName}. Al crear una cuenta o confirmar una reserva,
          aceptas estas condiciones y la politica de privacidad.
        </p>
        {(siteConfig.taxId || siteConfig.address) && (
          <p>
            {siteConfig.taxId ? `RUT: ${siteConfig.taxId}. ` : ''}
            {siteConfig.address ? `Domicilio: ${siteConfig.address}.` : ''}
          </p>
        )}
      </section>

      <section>
        <h2>2. Cuenta y uso responsable</h2>
        <p>
          Debes entregar informacion correcta, proteger tu contrasena y usar la cuenta solamente para fines
          legitimos. Las reservas automatizadas, fraudulentas o destinadas a bloquear disponibilidad pueden
          ser anuladas.
        </p>
      </section>

      <section>
        <h2>3. Reservas y disponibilidad</h2>
        <p>
          Los horarios se asignan segun disponibilidad real. Una seleccion queda temporalmente retenida
          mientras completas el pago y solo se confirma cuando la plataforma registra la autorizacion del
          proveedor de pagos. Si el pago no concluye dentro del plazo mostrado, el horario puede liberarse.
        </p>
      </section>

      <section>
        <h2>4. Precios y pagos</h2>
        <p>
          Los precios se muestran en pesos chilenos antes de pagar. El cobro se procesa mediante Webpay Plus
          de Transbank; {siteConfig.name} no almacena el numero completo ni las credenciales de tu tarjeta.
          El comprobante de Webpay y el estado visible en la cuenta respaldan el resultado de la operacion.
        </p>
      </section>

      <section>
        <h2>5. Cancelaciones y devoluciones</h2>
        <p>
          Las condiciones, plazos y procedimiento se detallan en la politica de cancelaciones. Cuando una
          devolucion corresponda, se gestionara por el mismo proveedor de pago y podra tardar segun el banco
          emisor.
        </p>
      </section>

      <section>
        <h2>6. Reglas del recinto</h2>
        <p>
          Los usuarios deben respetar el horario reservado, las normas de seguridad, la capacidad de la
          cancha y las instrucciones del personal. Los danos atribuibles al uso negligente pueden ser de
          responsabilidad de quien realizo la reserva.
        </p>
      </section>

      <section>
        <h2>7. Continuidad y cambios</h2>
        <p>
          Podemos realizar mantenciones o ajustes necesarios para seguridad y continuidad. Los cambios
          relevantes a estas condiciones se publicaran en esta pagina y no afectaran retroactivamente una
          reserva ya confirmada, salvo que sea necesario para cumplir la ley.
        </p>
      </section>
    </LegalDocument>
  );
}
