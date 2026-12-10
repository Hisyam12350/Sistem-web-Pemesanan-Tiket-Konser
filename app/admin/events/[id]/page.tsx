import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, CalendarX2, RefreshCw } from "lucide-react";
import { getServerSessionUser } from "@/lib/auth";
import { getEventDetailPageData } from "@/lib/eventDetail";
import { EventDetailClient } from "@/components/admin/events/detail/EventDetailClient";
import { EventDetailSkeleton } from "@/components/admin/events/detail/EventDetailSkeleton";

export const metadata: Metadata = {
  title: "Detail Operasional Event",
};

function EventNotFoundView({ idLabel }: { idLabel: string }) {
  return (
    <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-lg mx-auto bg-white border border-slate-200/80 rounded-2xl shadow-xs p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
          <CalendarX2 className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="font-heading text-lg font-bold text-slate-900">
            Event Konser Tidak Ditemukan
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            Event dengan ID{" "}
            <span className="font-mono font-semibold">{idLabel}</span> tidak
            tersedia di server atau sudah dihapus sebelumnya.
          </p>
        </div>
        <div className="pt-2">
          <Link
            href="/admin/events"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#094cb2] hover:bg-[#073c8d] text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Daftar Event</span>
          </Link>
        </div>
      </div>
    </main>
  );
}

function EventLoadErrorView({
  idLabel,
  errors,
}: {
  idLabel: string;
  errors: string[];
}) {
  return (
    <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-lg mx-auto bg-white border border-amber-200 rounded-2xl shadow-xs p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-heading text-lg font-bold text-slate-900">
            Gagal Memuat Detail Event
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            Server API sedang tidak dapat dijangkau atau membatasi permintaan
            untuk Event ID{" "}
            <span className="font-mono font-semibold">{idLabel}</span>.
          </p>
          {errors.length > 0 ? (
            <p className="font-mono text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 inline-block">
              {errors.join(", ")}
            </p>
          ) : null}
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            href={`/admin/events/${idLabel}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#094cb2] hover:bg-[#073c8d] text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>Coba Muat Ulang</span>
          </Link>
          <Link
            href="/admin/events"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Kembali ke Daftar Event</span>
          </Link>
        </div>
      </div>
    </main>
  );
}

async function EventDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [user, { id }] = await Promise.all([getServerSessionUser(), params]);

  if (!user) {
    redirect("/login");
  }

  if (user.role === "Scanner") {
    redirect("/scanner/events");
  }

  const parsedId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(parsedId) || parsedId <= 0) {
    return <EventNotFoundView idLabel={id} />;
  }

  const { event, categories, notFound, partialErrors } =
    await getEventDetailPageData(parsedId);

  if (notFound) {
    return <EventNotFoundView idLabel={id} />;
  }

  if (!event) {
    return <EventLoadErrorView idLabel={id} errors={partialErrors} />;
  }

  return (
    <EventDetailClient
      key={event.id}
      event={event}
      initialCategories={categories}
      partialErrors={partialErrors}
    />
  );
}

export default function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<EventDetailSkeleton />}>
      <EventDetailContent params={params} />
    </Suspense>
  );
}
