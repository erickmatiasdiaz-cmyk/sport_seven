import Link from 'next/link';
import { siteConfig } from '@/lib/site-config';

export default function LegalFooter() {
  return (
    <footer className="legal-footer">
      <nav aria-label="Informacion legal">
        <Link href="/terminos">Terminos</Link>
        <Link href="/privacidad">Privacidad</Link>
        <Link href="/cancelaciones">Cancelaciones</Link>
        <Link href="/contacto">Contacto</Link>
      </nav>
      <p>{siteConfig.name} · {new Date().getFullYear()}</p>
    </footer>
  );
}
