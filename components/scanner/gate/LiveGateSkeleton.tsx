export function LiveGateSkeleton() {
  return (
    <div className="flex flex-col w-full space-y-6 pb-8 animate-pulse">
      {/* Event Context Header Bar Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-9 w-28 rounded-xl bg-slate-200" />
          <div className="space-y-2">
            <div className="h-6 w-64 rounded-lg bg-slate-200" />
            <div className="h-3.5 w-48 rounded bg-slate-100" />
          </div>
        </div>
        <div className="h-14 w-56 rounded-xl bg-blue-100/70" />
      </div>

      {/* Balanced 6:6 Split Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="space-y-1.5">
              <div className="h-5 w-44 rounded bg-slate-200" />
              <div className="h-3.5 w-56 rounded bg-slate-100" />
            </div>
            <div className="h-9 w-44 rounded-xl bg-slate-100" />
          </div>
          <div className="w-full aspect-[16/10] rounded-2xl bg-slate-800/80" />
          <div className="h-10 w-full rounded-xl bg-slate-100" />
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
            <div className="flex justify-between">
              <div className="h-6 w-40 rounded-full bg-slate-200" />
              <div className="h-6 w-24 rounded-lg bg-slate-100" />
            </div>
            <div className="h-32 w-full rounded-xl bg-slate-100" />
          </div>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
            <div className="h-4 w-48 rounded bg-slate-200" />
            <div className="h-14 w-full rounded-xl bg-slate-100" />
            <div className="h-14 w-full rounded-xl bg-slate-100" />
          </div>
        </div>
      </div>

      {/* Bottom Recap Table Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="h-5 w-48 rounded bg-slate-200" />
        <div className="h-10 w-full rounded-xl bg-slate-100" />
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-12 w-full rounded-xl bg-slate-50" />
          ))}
        </div>
      </div>
    </div>
  );
}
