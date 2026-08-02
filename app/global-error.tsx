'use client';

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="es">
      <body>
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'sans-serif' }}>
          <div style={{ maxWidth: 440, textAlign: 'center' }}>
            <h1>No pudimos cargar Sport Seven</h1>
            <p>Intenta nuevamente. No vuelvas a pagar si estabas regresando desde Webpay.</p>
            <button type="button" onClick={reset} style={{ marginTop: 16, padding: '12px 18px', cursor: 'pointer' }}>
              Reintentar
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
