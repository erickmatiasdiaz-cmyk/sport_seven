export default function EnvironmentBanner() {
  if (process.env.TRANSBANK_ENVIRONMENT === 'production') return null;

  return (
    <div className="demo-banner" role="status">
      Modo demostracion: Webpay usa tarjetas de prueba y no realiza cobros reales.
    </div>
  );
}
