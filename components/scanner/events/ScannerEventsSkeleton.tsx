export function ScannerShellSkeleton() {
  return (
    <div className="min-h-screen bg-[#f4f6fa] flex flex-col">
      <div className="h-16 bg-[#091e42] border-b border-[#0e2b5c] px-4 sm:px-6 lg:px-8 flex items-center justify-between animate-pulse">
        <div className="flex items-center gap-3">
          <div className="h-6 w-28 rounded-lg bg-white/15" />
          <div className="h-6 w-36 rounded-full bg-white/10 hidden sm:block" />
        </div>
        <div className="flex items-center gap-3">
          <div className="h-7 w-32 rounded-full bg-white/10 hidden lg:block" />
          <div className="h-8 w-8 rounded-full bg-white/15" />
        </div>
      </div>
      <div className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <ScannerEventsSkeleton />
      </div>
    </div>
  );
}

export function ScannerEventsSkeleton() {
  return (
    <div className="flex flex-col w-full space-y-6 pb-8 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-64 rounded-lg bg-slate-200" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-36 rounded-xl bg-slate-200" />
          <div className="h-10 w-32 rounded-xl bg-slate-200" />
        </div>
      </div>

      {/* 4 KPI Strip Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-3"
          >
            <div className="space-y-2 flex-1">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="h-7 w-14 rounded-lg bg-slate-200" />
              <div className="h-3 w-28 rounded bg-slate-100" />
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-200/80 shrink-0" />
          </div>
        ))}
      </div>

      {/* Filter & Search Bar Skeleton */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-xl bg-blue-200/70" />
          <div className="h-8 w-28 rounded-xl bg-slate-100" />
          <div className="h-8 w-24 rounded-xl bg-slate-100" />
          <div className="h-8 w-20 rounded-xl bg-slate-100" />
        </div>
        <div className="h-9 w-full lg:w-72 rounded-xl bg-slate-100" />
      </div>

      {/* Master-Detail Split Skeleton (5:7) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-3">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white p-4 rounded-2xl border border-slate-200/80 flex items-center gap-3.5"
            >
              <div className="w-16 h-16 rounded-xl bg-slate-200 shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-3/4 rounded bg-slate-200" />
                <div className="h-3 w-1/2 rounded bg-slate-100" />
                <div className="h-3 w-2/3 rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
          <div className="h-52 w-full bg-slate-200" />
          <div className="p-6 space-y-4">
            <div className="h-6 w-2/3 rounded-lg bg-slate-200" />
            <div className="h-4 w-1/2 rounded bg-slate-100" />
            <div className="h-24 w-full rounded-xl bg-slate-100" />
            <div className="h-20 w-full rounded-xl bg-slate-100" />
            <div className="flex gap-3 pt-2">
              <div className="h-11 flex-1 rounded-xl bg-blue-200/70" />
              <div className="h-11 w-44 rounded-xl bg-slate-200" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
