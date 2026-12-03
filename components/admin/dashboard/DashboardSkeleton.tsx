export function AdminShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#f4f6fa] flex flex-row">
      {/* Sidebar Skeleton */}
      <aside className="hidden lg:flex w-64 bg-[#091e42] border-r border-[#0e2b5c] flex-col shrink-0 min-h-screen">
        <div className="h-16 px-6 border-b border-[#0e2b5c] flex items-center bg-[#061329]/40">
          <div className="h-6 w-24 rounded-md bg-white/10 animate-pulse" />
        </div>
        <div className="flex-1 py-6 px-4 space-y-3">
          {Array.from({ length: 7 }).map((_, idx) => (
            <div
              key={idx}
              className="h-10 rounded-xl bg-white/5 animate-pulse"
            />
          ))}
        </div>
      </aside>

      {/* Main Content Area Skeleton */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white/90 border-b border-slate-200 px-6 sm:px-8 flex items-center justify-between">
          <div className="h-4 w-44 rounded bg-slate-200 animate-pulse" />
          <div className="flex items-center gap-3">
            <div className="h-8 w-28 rounded-lg bg-slate-100 animate-pulse hidden md:block" />
            <div className="w-9 h-9 rounded-full bg-slate-200 animate-pulse" />
          </div>
        </header>
        <DashboardSkeleton />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header Card Skeleton */}
      <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-card space-y-3">
        <div className="h-5 w-52 rounded-md bg-slate-100 animate-pulse" />
        <div className="h-8 w-80 max-w-full rounded-lg bg-slate-200 animate-pulse" />
        <div className="h-4 w-96 max-w-full rounded bg-slate-100 animate-pulse" />
      </div>

      {/* 4 KPI Cards Skeleton */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-card space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-28 rounded bg-slate-100 animate-pulse" />
              <div className="w-9 h-9 rounded-xl bg-slate-100 animate-pulse" />
            </div>
            <div className="h-8 w-24 rounded-lg bg-slate-200 animate-pulse" />
            <div className="pt-3 border-t border-slate-100 flex justify-between">
              <div className="h-3 w-24 rounded bg-slate-100 animate-pulse" />
              <div className="h-3 w-16 rounded bg-slate-100 animate-pulse" />
            </div>
          </div>
        ))}
      </section>

      {/* Bento 8:4 Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-card p-5 space-y-4">
          <div className="flex justify-between items-center">
            <div className="h-5 w-44 rounded bg-slate-200 animate-pulse" />
            <div className="h-8 w-56 rounded-lg bg-slate-100 animate-pulse" />
          </div>
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-12 rounded-xl bg-slate-50 animate-pulse"
            />
          ))}
        </div>
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 shadow-card p-5 space-y-4">
          <div className="h-5 w-40 rounded bg-slate-200 animate-pulse" />
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-24 rounded-xl bg-slate-50 animate-pulse"
            />
          ))}
        </div>
      </div>
    </main>
  );
}
