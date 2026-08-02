import type { Metadata } from 'next';
import LegalDocument from '@/components/legal-document';
import { siteConfig } from '@/lib/site-config';

export const metadata: Metadata = {
  title: `Privacidad | ${siteConfig.name}`,
  description: `Tratamiento de datos personales en ${siteConfig.name}.`,
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      eyebrow="Proteccion de datos"
      title="Politica de privacidad"
      description="Explicamos que datos usamos, para que los necesitamos y como puedes ejercer tus derechos."
    >
      <p className="legal-updated">Ultima actualizacion: 1 de agosto de 2026.</p>

      <section>
        <h2>1. Responsable</h2>
        <p>
          {siteConfig.legalName} es responsable del tratamiento asociado a cuentas, reservas y atencion de
          usuarios en esta plataforma.
        </p>
      </section>

      <section>
        <h2>2. Datos tratados</h2>
        <p>
          Podemos tratar nombre, correo electronico, telefono, credenciales protegidas mediante hash,
          historial de reservas, importes y referencias tecnicas de pago. No almacenamos el numero completo,
          CVV ni clave bancaria de las tarjetas.
        </p>
      </section>

      <section>
        <h2>3. Finalidades</h2>
        <p>
          Usamos los datos para crear y proteger tu cuenta, administrar disponibilidad, procesar y conciliar
          pagos, gestionar cancelaciones, prevenir fraude, responder solicitudes y cumplir obligaciones
          legales o contables.
        </p>
      </section>

      <section>
        <h2>4. Proveedores</h2>
        <p>
          La operacion utiliza proveedores de infraestructura y pago, actualmente Vercel, Supabase y
          Transbank. Solo se comparte la informacion necesaria para prestar cada servicio y bajo sus medidas
          de seguridad y condiciones aplicables.
        </p>
      </section>

      <section>
        <h2>5. Conservacion y seguridad</h2>
        <p>
          Conservamos la informacion mientras la cuenta o la relacion contractual se mantenga y por los
          plazos exigidos para respaldo, conciliacion y obligaciones legales. Aplicamos controles de acceso,
          cifrado en transito, sesiones firmadas y restricciones de base de datos.
        </p>
      </section>

      <section>
        <h2>6. Tus derechos</h2>
        <p>
          Puedes solicitar acceso, rectificacion, eliminacion o informacion sobre el uso de tus datos a
          traves del canal publicado en la pagina de contacto. Algunas solicitudes pueden requerir verificar
          identidad o conservar antecedentes que la ley obligue a mantener.
        </p>
      </section>

      <section>
        <h2>7. Cambio de operador</h2>
        <p>
          Si el negocio o la plataforma cambia de propietario, los datos solo podran transferirse junto con
          las obligaciones de privacidad aplicables. Informaremos cualquier cambio relevante de responsable
          o finalidad por un medio razonable.
        </p>
      </section>
    </LegalDocument>
  );
}
