import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, CalendarX2 } from "lucide-react";
import { getServerSessionUser } from "@/lib/auth";
import { getEventEditPageData } from "@/lib/events";
import { EventFormClient } from "@/components/admin/events/EventFormClient";
import { EventFormSkeleton } from "@/components/admin/events/EventFormSkeleton";

export const metadata: Metadata = {
  title: "Edit Event Konser",
};

function EventNotFoundView({ idLabel }: { idLabel: string }) {
  return (
    <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-lg mx-auto bg-white border border-slate-200/80 rounded-2xl shadow-card p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
          <CalendarX2 className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="font-heading text-lg font-bold text-slate-900">
            Event Konser Tidak Ditemukan
          </h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            Event dengan ID <span className="font-mono font-semibold">{idLabel}</span>{" "}
            tidak tersedia di server atau sudah dihapus sebelumnya.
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

async function EditEventContent({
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

  const { event, notFound, genres, venues, partialErrors } =
    await getEventEditPageData(parsedId);

  if (notFound || !event) {
    return <EventNotFoundView idLabel={id} />;
  }

  return (
    <EventFormClient
      mode="edit"
      initialEvent={event}
      genres={genres}
      venues={venues}
      partialErrors={partialErrors}
    />
  );
}

export default function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<EventFormSkeleton />}>
      <EditEventContent params={params} />
    </Suspense>
  );
}
