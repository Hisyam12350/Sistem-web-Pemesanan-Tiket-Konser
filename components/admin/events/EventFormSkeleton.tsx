export function EventFormSkeleton() {
  return (
    <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-8">
      <div className="max-w-4xl mx-auto space-y-6 pb-28">
        {/* Header Skeleton */}
        <div className="pb-4 border-b border-slate-200/80 space-y-2.5">
          <div className="h-4 w-40 rounded bg-slate-200 animate-pulse" />
          <div className="flex items-center gap-3">
            <div className="h-8 w-72 max-w-full rounded-lg bg-slate-200 animate-pulse" />
            <div className="h-6 w-32 rounded-md bg-blue-50 animate-pulse" />
          </div>
          <div className="h-4 w-96 max-w-full rounded bg-slate-100 animate-pulse" />
        </div>

        {/* 3 Stacked Cards Skeleton */}
        {[1, 2, 3].map((card) => (
          <div
            key={card}
            className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-card space-y-5"
          >
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-blue-50 animate-pulse" />
                <div className="space-y-1.5">
                  <div className="h-4 w-48 rounded bg-slate-200 animate-pulse" />
                  <div className="h-3 w-64 max-w-full rounded bg-slate-100 animate-pulse" />
                </div>
              </div>
              <div className="h-6 w-24 rounded bg-slate-100 animate-pulse hidden sm:block" />
            </div>

            <div className="space-y-4">
              <div className="h-11 w-full rounded-xl bg-slate-100 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="h-11 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-11 rounded-xl bg-slate-100 animate-pulse" />
              </div>
              <div className="h-24 w-full rounded-xl bg-slate-100 animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
