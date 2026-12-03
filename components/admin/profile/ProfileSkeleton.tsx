export function ProfileSkeleton() {
  return (
    <main className="flex-1 max-w-7xl w-full mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200/70">
        <div className="space-y-2">
          <div className="h-3.5 w-44 rounded bg-slate-200 animate-pulse" />
          <div className="h-8 w-80 max-w-full rounded-lg bg-slate-200 animate-pulse" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-100 animate-pulse" />
        </div>
        <div className="h-9 w-44 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>

      {/* 4:8 Grid Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/90 p-6 space-y-5">
          <div className="flex flex-col items-center space-y-3">
            <div className="w-20 h-20 rounded-full bg-slate-200 animate-pulse" />
            <div className="h-5 w-32 rounded bg-slate-200 animate-pulse" />
            <div className="h-3.5 w-40 rounded bg-slate-100 animate-pulse" />
            <div className="h-6 w-36 rounded-full bg-slate-100 animate-pulse" />
          </div>
          <div className="pt-5 border-t border-slate-100 space-y-3">
            <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
            <div className="h-4 w-full rounded bg-slate-100 animate-pulse" />
            <div className="h-16 w-full rounded-lg bg-slate-100 animate-pulse" />
          </div>
        </div>

        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
          <div className="h-12 bg-slate-50 border-b border-slate-200 px-6 flex items-center gap-4">
            <div className="h-4 w-44 rounded bg-slate-200 animate-pulse" />
            <div className="h-4 w-40 rounded bg-slate-100 animate-pulse" />
          </div>
          <div className="p-6 sm:p-7 space-y-5">
            <div className="h-16 w-full rounded-xl bg-blue-50/50 animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
            </div>
            <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-12 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        </div>
      </div>
    </main>
  );
}
