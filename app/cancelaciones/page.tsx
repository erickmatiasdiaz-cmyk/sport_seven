import type { Metadata } from 'next';
import LegalDocument from '@/components/legal-document';
import { siteConfig } from '@/lib/site-config';

export const metadata: Metadata = {
  title: `Cancelaciones y devoluciones | ${siteConfig.name}`,
  description: `Politica de cancelaciones y devoluciones de ${siteConfig.name}.`,
};

const cancellationHours = Number(process.env.CANCELLATION_WINDOW_HOURS || 24);

export default function CancellationsPage() {
  return (
    <LegalDocument
      eyebrow="Reservas y pagos"
      title="Cancelaciones y devoluciones"
      description="Consulta el plazo para cancelar, cuando corresponde una devolucion y como seguimos cada caso."
    >
      <p className="legal-updated">Ultima actualizacion: 1 de agosto de 2026.</p>

      <section>
        <h2>Reservas pendientes de pago</h2>
        <p>
          Puedes cancelar una reserva pendiente antes de pagar. Si el plazo de retencion vence, el sistema la
          marcara como expirada y liberara el horario automaticamente.
        </p>
      </section>

      <section>
        <h2>Reservas pagadas</h2>
        <p>
          Puedes solicitar la cancelacion desde tu cuenta con al menos {cancellationHours} horas de
          anticipacion al inicio. Fuera de ese plazo, el caso requiere revision del operador y puede no dar
          derecho a devolucion, salvo que la ley disponga otra cosa.
        </p>
      </section>

      <section>
        <h2>Cancelacion por el operador</h2>
        <p>
          Si el recinto no puede prestar el servicio reservado, podras elegir una reprogramacion disponible o
          la devolucion del importe pagado.
        </p>
      </section>

      <section>
        <h2>Proceso de devolucion</h2>
        <p>
          Las devoluciones aprobadas se solicitan a Transbank por el mismo token de la compra. El sistema
          registra el resultado para conciliacion; la fecha en que el abono aparece depende de Transbank y del
          banco emisor.
        </p>
      </section>

      <section>
        <h2>Problemas durante el pago</h2>
        <p>
          Si Webpay autorizo un cobro pero el horario no pudo confirmarse, el pago queda marcado para revision
          y devolucion. No vuelvas a pagar hasta que el estado aparezca actualizado o recibas respuesta del
          operador.
        </p>
      </section>
    </LegalDocument>
  );
}
