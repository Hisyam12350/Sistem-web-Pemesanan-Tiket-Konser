export function VenuesSkeleton() {
  return (
    <div className="flex flex-col w-full space-y-6 animate-pulse">
      {/* Page Header Skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2.5 flex-1">
          <div className="flex items-center gap-2.5">
            <div className="h-3.5 w-48 rounded bg-slate-200" />
            <div className="h-5 w-28 rounded-full bg-slate-200" />
          </div>
          <div className="h-8 w-80 max-w-full rounded-lg bg-slate-200" />
          <div className="h-4 w-[32rem] max-w-full rounded bg-slate-200/80" />
        </div>
        <div className="h-10 w-40 rounded-xl bg-slate-200 shrink-0" />
      </div>

      {/* 4 KPI Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 border-l-4 border-l-slate-300 shadow-xs"
          >
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <div className="h-3 w-24 rounded bg-slate-200" />
                <div className="h-7 w-16 rounded bg-slate-200" />
              </div>
              <div className="w-10 h-10 rounded-xl bg-slate-100" />
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100">
              <div className="h-3 w-40 rounded bg-slate-100" />
            </div>
          </div>
        ))}
      </div>

      {/* Search & Filter Bar Skeleton */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          <div className="h-9 w-28 rounded-lg bg-slate-200" />
          <div className="h-9 w-20 rounded-lg bg-slate-100" />
          <div className="h-9 w-24 rounded-lg bg-slate-100" />
          <div className="h-9 w-24 rounded-lg bg-slate-100" />
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="h-10 w-full sm:w-64 rounded-xl bg-slate-100" />
          <div className="h-10 w-full sm:w-44 rounded-xl bg-slate-100" />
          <div className="h-4 w-20 rounded bg-slate-200" />
        </div>
      </div>

      {/* Horizontal Venue Cards Skeleton */}
      <div className="space-y-4">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 sm:p-5 flex flex-col md:flex-row items-center gap-5"
          >
            <div className="w-full md:w-56 h-36 rounded-xl bg-slate-200 shrink-0" />
            <div className="flex-1 w-full space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="h-5 w-14 rounded bg-slate-200" />
                <div className="h-5 w-24 rounded-full bg-slate-100" />
              </div>
              <div className="h-6 w-64 max-w-full rounded bg-slate-200" />
              <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
              <div className="flex items-center gap-3 pt-1">
                <div className="h-4 w-36 rounded bg-slate-100" />
                <div className="h-2 w-40 rounded-full bg-slate-200" />
              </div>
            </div>
            <div className="w-full md:w-auto flex flex-col md:items-end gap-3 shrink-0">
              <div className="h-6 w-40 rounded-full bg-slate-100" />
              <div className="flex items-center gap-2">
                <div className="h-8 w-24 rounded-lg bg-slate-200" />
                <div className="h-8 w-16 rounded-lg bg-slate-100" />
                <div className="h-8 w-18 rounded-lg bg-slate-100" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
