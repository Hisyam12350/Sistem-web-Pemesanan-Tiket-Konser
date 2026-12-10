export function EventsSkeleton() {
  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="h-4 w-48 rounded-full bg-slate-200 animate-pulse" />
          <div className="h-8 w-80 max-w-full rounded-lg bg-slate-200 animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-100 animate-pulse" />
        </div>
        <div className="h-10 w-44 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>

      {/* Filter & Search Bar Skeleton */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="h-11 w-96 max-w-full rounded-xl bg-slate-100 animate-pulse" />
        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
          <div className="h-10 sm:w-72 rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-10 sm:w-44 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      </div>

      {/* Table Skeleton */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden">
        <div className="h-12 bg-slate-50 border-b border-slate-200" />
        <div className="divide-y divide-slate-200 p-4 space-y-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between gap-4 pt-2 first:pt-0"
            >
              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                <div className="w-20 h-12 rounded-lg bg-slate-100 animate-pulse shrink-0" />
                <div className="space-y-2 flex-1 max-w-xs">
                  <div className="h-4 w-48 rounded bg-slate-200 animate-pulse" />
                  <div className="h-3 w-12 rounded bg-slate-100 animate-pulse" />
                </div>
              </div>
              <div className="hidden md:block h-4 w-36 rounded bg-slate-100 animate-pulse" />
              <div className="hidden sm:block h-6 w-16 rounded-full bg-slate-100 animate-pulse" />
              <div className="h-8 w-40 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
