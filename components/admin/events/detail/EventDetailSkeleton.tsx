export function EventDetailSkeleton() {
  return (
    <main className="flex-1 max-w-7xl w-full mx-auto p-6 sm:p-8 space-y-6 animate-pulse">
      {/* Event Summary Header Card Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-5 w-full">
            <div className="w-full sm:w-44 aspect-video rounded-xl bg-slate-200 shrink-0" />
            <div className="space-y-3 flex-1 w-full">
              <div className="h-3.5 w-36 bg-slate-200 rounded" />
              <div className="flex flex-wrap items-center gap-2">
                <div className="h-7 w-72 max-w-full bg-slate-200 rounded-lg" />
                <div className="h-5 w-20 bg-slate-200 rounded-full" />
                <div className="h-5 w-16 bg-slate-200 rounded-full" />
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <div className="h-4 w-56 bg-slate-100 rounded" />
                <div className="h-4 w-36 bg-slate-100 rounded" />
                <div className="h-4 w-48 bg-slate-100 rounded" />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="h-10 w-36 bg-slate-200 rounded-xl" />
            <div className="h-10 w-10 bg-slate-200 rounded-xl" />
          </div>
        </div>
      </div>

      {/* Tabs Bar Skeleton */}
      <div className="flex items-center justify-between flex-wrap gap-4 border-b border-slate-200 pb-2">
        <div className="bg-slate-100 border border-slate-200/80 p-1.5 rounded-xl inline-flex gap-2">
          <div className="h-9 w-48 bg-slate-200 rounded-lg" />
          <div className="h-9 w-52 bg-slate-200/70 rounded-lg" />
          <div className="h-9 w-56 bg-slate-200/70 rounded-lg" />
        </div>
        <div className="h-4 w-40 bg-slate-200 rounded" />
      </div>

      {/* Table Card Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/50">
          <div className="space-y-2">
            <div className="h-6 w-60 bg-slate-200 rounded" />
            <div className="h-3.5 w-80 max-w-full bg-slate-100 rounded" />
          </div>
          <div className="h-10 w-44 bg-slate-200 rounded-xl" />
        </div>
        <div className="divide-y divide-slate-200">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="p-5 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 flex-1">
                <div className="w-3 h-3 rounded-full bg-slate-200" />
                <div className="space-y-2">
                  <div className="h-4 w-44 bg-slate-200 rounded" />
                  <div className="h-3 w-24 bg-slate-100 rounded" />
                </div>
              </div>
              <div className="h-4 w-24 bg-slate-100 rounded hidden md:block" />
              <div className="h-4 w-28 bg-slate-200 rounded" />
              <div className="h-6 w-36 bg-slate-100 rounded hidden sm:block" />
              <div className="h-8 w-20 bg-slate-100 rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
