export default function Loading() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center bg-[#F8FAFC]" aria-busy="true">
      <div className="text-center">
        <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-[#FDE2C2] border-t-[#F7931E]" />
        <p className="mt-4 text-sm font-semibold text-[#64748B]">Cargando Sport Seven...</p>
      </div>
    </main>
  );
}
