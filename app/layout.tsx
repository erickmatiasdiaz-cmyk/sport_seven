import type { Metadata } from 'next';
import '@fontsource-variable/bricolage-grotesque';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import BottomNav from '@/components/bottom-nav';
import EnvironmentBanner from '@/components/environment-banner';
import LegalFooter from '@/components/legal-footer';
import { siteConfig } from '@/lib/site-config';

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.appUrl),
  title: 'Sport Seven - Reserva Cancha',
  description: 'Sistema de reserva de canchas deportivas',
  icons: {
    icon: '/sport-seven-icon.png',
    apple: '/sport-seven-icon.png',
  },
  openGraph: {
    title: 'Sport Seven - Reserva tu cancha',
    description: 'Reserva canchas de futbol online, con horarios reales y pago sin llamadas.',
    type: 'website',
    locale: 'es_CL',
    siteName: 'Sport Seven',
    images: [
      {
        url: '/sport-seven-logo.png',
        width: 512,
        height: 512,
        alt: 'Sport Seven',
      },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es">
      <body>
        <AuthProvider>
          <div className="mobile-container">
            <EnvironmentBanner />
            {children}
            <LegalFooter />
            <BottomNav />
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
