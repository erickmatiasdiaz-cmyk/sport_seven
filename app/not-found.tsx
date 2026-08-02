import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#F8FAFC] px-5">
      <div className="max-w-md text-center">
        <p className="text-6xl font-black text-[#F7931E]">404</p>
        <h1 className="mt-3 text-2xl font-black text-[#0F172A]">Esta pagina no existe</h1>
        <p className="mt-2 text-sm text-[#64748B]">Vuelve al inicio para revisar las canchas y horarios disponibles.</p>
        <Link href="/" className="btn-primary mt-6 inline-flex text-sm">Volver al inicio</Link>
      </div>
    </main>
  );
}
