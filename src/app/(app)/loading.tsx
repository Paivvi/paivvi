export default function AppLoading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Carregando">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-3">
          <div className="h-3 w-24 animate-pulse rounded-full bg-brand-100" />
          <div className="h-8 w-56 animate-pulse rounded-xl bg-brand-100" />
        </div>
        <div className="hidden h-10 w-36 animate-pulse rounded-xl bg-brand-100 sm:block" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-28 animate-pulse rounded-2xl border border-brand-100 bg-white"
          />
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="h-80 animate-pulse rounded-2xl border border-brand-100 bg-white" />
        <div className="h-80 animate-pulse rounded-2xl border border-brand-100 bg-white" />
      </div>

      <div className="h-56 animate-pulse rounded-2xl border border-brand-100 bg-white" />
    </div>
  );
}
