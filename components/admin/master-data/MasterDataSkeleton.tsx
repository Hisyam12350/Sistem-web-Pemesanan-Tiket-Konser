export function MasterDataSkeleton() {
  return (
    <div className="flex flex-col w-full space-y-6 pb-8 animate-pulse">
      {/* Page Header Card Skeleton */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/70 shadow-sm">
        <div className="space-y-2.5 flex-1">
          <div className="flex items-center gap-2">
            <div className="h-5 w-32 rounded-full bg-blue-100/80" />
            <div className="h-4 w-52 rounded bg-slate-200" />
          </div>
          <div className="h-7 w-80 max-w-full rounded-lg bg-slate-200" />
          <div className="h-4 w-96 max-w-full rounded bg-slate-100" />
        </div>
        <div className="h-10 w-40 rounded-xl bg-slate-200 shrink-0" />
      </div>

      {/* Section 1: Katalog Tipe Tempat Skeleton */}
      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-6 w-44 rounded bg-slate-200" />
              <div className="h-5 w-44 rounded-full bg-blue-100/80" />
            </div>
            <div className="h-4 w-80 max-w-full rounded bg-slate-100" />
          </div>
          <div className="flex items-center gap-2 w-full lg:w-auto">
            <div className="h-10 flex-1 lg:w-64 rounded-xl bg-slate-100" />
            <div className="h-10 w-28 rounded-xl bg-blue-200/70" />
            <div className="h-10 w-24 rounded-xl bg-slate-200" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-slate-50 p-4 rounded-xl border border-slate-200/60 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-slate-200 shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-4 w-28 rounded bg-slate-200" />
                  <div className="h-3 w-12 rounded bg-slate-200/70" />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/50">
                <div className="h-5 w-20 rounded-md bg-slate-200/80" />
                <div className="flex items-center gap-1">
                  <div className="w-7 h-7 rounded-lg bg-slate-200/70" />
                  <div className="w-7 h-7 rounded-lg bg-slate-200/70" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Daftar Genre Musik Skeleton */}
      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <div className="h-6 w-40 rounded bg-slate-200" />
              <div className="h-5 w-36 rounded-full bg-blue-100/80" />
            </div>
            <div className="h-4 w-80 max-w-full rounded bg-slate-100" />
          </div>
          <div className="flex items-center gap-3 w-full lg:w-auto">
            <div className="h-10 flex-1 lg:w-64 rounded-xl bg-slate-100" />
            <div className="h-10 w-40 rounded-xl bg-blue-200/70" />
          </div>
        </div>

        <div className="space-y-3">
          <div className="h-10 w-full rounded-xl bg-slate-100" />
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={idx}
              className="h-14 w-full rounded-xl bg-slate-50 border border-slate-100"
            />
          ))}
        </div>
      </section>
    </div>
  );
}
