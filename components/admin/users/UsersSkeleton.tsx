export function UsersSkeleton() {
  return (
    <div className="flex flex-col w-full space-y-6 pb-8 animate-pulse">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="h-7 w-56 rounded-lg bg-slate-200" />
            <div className="h-6 w-36 rounded-full bg-blue-100" />
          </div>
          <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-32 rounded-xl bg-slate-200" />
          <div className="h-10 w-40 rounded-xl bg-blue-200/70" />
        </div>
      </div>

      {/* RBAC Info Banner Skeleton */}
      <div className="h-14 w-full rounded-2xl bg-amber-100/60 border border-amber-200/60" />

      {/* 4 KPI Cards Skeleton */}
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
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-xl bg-blue-200/70" />
          <div className="h-8 w-24 rounded-xl bg-slate-100" />
          <div className="h-8 w-20 rounded-xl bg-slate-100" />
          <div className="h-8 w-20 rounded-xl bg-slate-100" />
          <div className="h-8 w-24 rounded-xl bg-slate-100" />
        </div>
        <div className="h-9 w-full md:w-72 rounded-xl bg-slate-100" />
      </div>

      {/* Directory Table Skeleton */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="h-5 w-48 rounded bg-slate-200" />
          <div className="h-4 w-36 rounded bg-slate-100" />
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
