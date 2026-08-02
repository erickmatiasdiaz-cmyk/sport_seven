import Link from 'next/link';

interface LegalDocumentProps {
  eyebrow: string;
  title: string;
  description: string;
  children: React.ReactNode;
}

export default function LegalDocument({
  eyebrow,
  title,
  description,
  children,
}: LegalDocumentProps) {
  return (
    <main className="page-content min-h-screen bg-[#F8FAFC]">
      <header className="premium-top-gradient">
        <div className="relative header-container px-5 pb-8 pt-6">
          <Link href="/" className="inline-flex items-center text-sm font-semibold text-white/75 hover:text-white">
            <span aria-hidden="true" className="mr-1">←</span>
            Volver al inicio
          </Link>
          <p className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-white/60">{eyebrow}</p>
          <h1 className="mt-2 text-3xl font-black leading-tight text-white">{title}</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/78">{description}</p>
        </div>
      </header>

      <article className="legal-document mx-auto max-w-3xl px-5 py-8">
        {children}
      </article>
    </main>
  );
}
