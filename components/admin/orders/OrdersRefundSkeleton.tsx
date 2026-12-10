export function OrdersRefundSkeleton() {
  return (
    <div className="flex flex-col w-full space-y-6 pb-8 animate-pulse">
      {/* Header & Action Bar Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-80 max-w-full rounded-lg bg-slate-200" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-32 rounded-xl bg-slate-200" />
          <div className="h-10 w-36 rounded-xl bg-blue-200/70" />
        </div>
      </div>

      {/* 4 KPI Cards Skeleton */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex items-center justify-between gap-3"
          >
            <div className="space-y-2 flex-1">
              <div className="h-3 w-24 rounded bg-slate-200" />
              <div className="h-7 w-16 rounded-lg bg-slate-200" />
              <div className="h-3 w-28 rounded bg-slate-100" />
            </div>
            <div className="w-12 h-12 rounded-2xl bg-slate-200/80 shrink-0" />
          </div>
        ))}
      </div>

      {/* Main Table Card Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="h-9 w-36 rounded-xl bg-blue-200/70" />
            <div className="h-9 w-36 rounded-xl bg-slate-100" />
            <div className="h-9 w-32 rounded-xl bg-slate-100" />
          </div>
          <div className="flex items-center gap-3">
            <div className="h-9 w-56 rounded-xl bg-slate-100" />
            <div className="h-9 w-32 rounded-xl bg-slate-100" />
          </div>
        </div>
        <div className="p-6 space-y-3">
          <div className="h-10 w-full rounded-xl bg-slate-100" />
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-14 w-full rounded-xl bg-slate-50 border border-slate-100"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
